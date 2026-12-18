const API_ORIGIN = "https://api.mangadex.org";
const ALLOWED_IMAGE_HOSTS = new Set([
  "uploads.mangadex.org",
  "uploads.mangadex.network"
]);

function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function safeImageUrl(raw) {
  let target;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }

  const hostAllowed =
    ALLOWED_IMAGE_HOSTS.has(target.hostname) ||
    target.hostname.endsWith(".mangadex.network");

  if (
    target.protocol !== "https:" ||
    !hostAllowed ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !/^\/(?:data|data-saver)\/[a-f0-9]{32}\/[^/]+$/i.test(target.pathname)
  ) {
    return null;
  }
  return target;
}

function safeApiPath(raw) {
  if (
    typeof raw !== "string" ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    raw.includes("..") ||
    raw.length > 5000
  ) {
    return null;
  }

  let target;
  try {
    target = new URL(raw, API_ORIGIN);
  } catch {
    return null;
  }

  if (target.origin !== API_ORIGIN) return null;

  const isMangaSearch = target.pathname === "/manga";
  const isMangaFeed = /^\/manga\/[0-9a-f-]{36}\/feed$/i.test(target.pathname);
  const isAtHome = /^\/at-home\/server\/[0-9a-f-]{36}$/i.test(target.pathname);
  if (!isMangaSearch && !isMangaFeed && !isAtHome) return null;

  // Force safe-only filtering on every list/feed request.
  if (isMangaSearch || isMangaFeed) {
    const ratings = target.searchParams.getAll("contentRating[]");
    if (ratings.some(value => value !== "safe")) return null;
    if (ratings.length === 0) target.searchParams.append("contentRating[]", "safe");
  }

  return target;
}

export async function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError("Method not allowed", 405);
  }

  const incoming = new URL(request.url);

  if (incoming.searchParams.get("image") === "1") {
    const target = safeImageUrl(incoming.searchParams.get("url") || "");
    if (!target) return jsonError("Invalid MangaDex image URL", 400);

    try {
      const upstream = await fetch(target.toString(), {
        method: request.method,
        headers: {
          "accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
          "referer": "https://mangadex.org/"
        },
        cf: { cacheEverything: true, cacheTtl: 86400 }
      });

      if (!upstream.ok) {
        return new Response("MangaDex image unavailable", {
          status: upstream.status,
          headers: { "cache-control": "no-store" }
        });
      }

      const contentType = upstream.headers.get("content-type") || "";
      if (!contentType.toLowerCase().startsWith("image/")) {
        return new Response("Unexpected image response", { status: 502 });
      }

      const headers = new Headers();
      headers.set("content-type", contentType);
      headers.set("cache-control", "public, max-age=86400, stale-while-revalidate=604800");
      headers.set("x-content-type-options", "nosniff");
      const etag = upstream.headers.get("etag");
      if (etag) headers.set("etag", etag);
      return new Response(request.method === "HEAD" ? null : upstream.body, {
        status: 200,
        headers
      });
    } catch {
      return new Response("MangaDex image request failed", { status: 502 });
    }
  }

  const target = safeApiPath(incoming.searchParams.get("path"));
  if (!target) return jsonError("Invalid MangaDex API path", 400);

  try {
    const upstream = await fetch(target.toString(), {
      method: request.method,
      headers: {
        "accept": "application/json",
        "user-agent": "THLIF/1.0 (MangaDex API client)"
      },
      cf: { cacheEverything: true, cacheTtl: 45 }
    });

    const headers = new Headers();
    headers.set("content-type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    headers.set("cache-control", upstream.ok ? "public, max-age=30, stale-while-revalidate=90" : "no-store");
    headers.set("x-content-type-options", "nosniff");
    for (const name of ["retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }

    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers
    });
  } catch {
    return jsonError("MangaDex upstream is temporarily unavailable", 502);
  }
}
