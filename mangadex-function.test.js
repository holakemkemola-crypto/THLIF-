import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/mangadex.js";

const makeRequest = (url, method = "GET") => new Request(`https://thlif.test${url}`, { method });

test("rejects arbitrary upstream paths", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("should not fetch"); };
  const response = await onRequest({ request: makeRequest("/api/mangadex?path=https%3A%2F%2Fevil.test") });
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test("proxies only the MangaDex API and preserves JSON", async () => {
  let requested = "";
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(JSON.stringify({ result: "ok", data: [] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  const path = encodeURIComponent("/manga?limit=1&contentRating%5B%5D=safe");
  const response = await onRequest({ request: makeRequest(`/api/mangadex?path=${path}`) });
  assert.equal(response.status, 200);
  assert.match(requested, /^https:\/\/api\.mangadex\.org\/manga\?/);
  assert.deepEqual(await response.json(), { result: "ok", data: [] });
});

test("rejects non-safe MangaDex content filters", async () => {
  globalThis.fetch = async () => new Response("should not fetch", { status: 200 });
  const path = encodeURIComponent("/manga?contentRating%5B%5D=erotica");
  const response = await onRequest({ request: makeRequest(`/api/mangadex?path=${path}`) });
  assert.equal(response.status, 400);
});

test("proxies only valid MangaDex chapter image paths", async () => {
  let requested = "";
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "content-type": "image/jpeg" }
    });
  };
  const imageUrl = "https://uploads.mangadex.org/data/" + "a".repeat(32) + "/page.jpg";
  const response = await onRequest({
    request: makeRequest(`/api/mangadex?image=1&url=${encodeURIComponent(imageUrl)}`)
  });
  assert.equal(response.status, 200);
  assert.equal(requested, imageUrl);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
});

test("rejects untrusted image hosts", async () => {
  globalThis.fetch = async () => new Response("should not fetch", { status: 200 });
  const imageUrl = "https://evil.example/data/" + "a".repeat(32) + "/page.jpg";
  const response = await onRequest({
    request: makeRequest(`/api/mangadex?image=1&url=${encodeURIComponent(imageUrl)}`)
  });
  assert.equal(response.status, 400);
});

test("adds safe-only filter when a caller omits content rating", async () => {
  let requested = "";
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(JSON.stringify({ result: "ok", data: [] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  const response = await onRequest({ request: makeRequest(`/api/mangadex?path=${encodeURIComponent("/manga?limit=1")}`) });
  assert.equal(response.status, 200);
  assert.match(requested, /contentRating%5B%5D=safe/);
});
