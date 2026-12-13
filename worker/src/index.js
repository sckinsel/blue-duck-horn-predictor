// Hired Hand reader for the horn predictor.
// Animal pages come back as JSON. Photos are proxied with CORS so a canvas can export them.
import parse from "../../hiredhand-parse.js";

export function animalPayload(html, pageUrl) {
  return parse.animalPayload(html, pageUrl);
}

const LISTINGS = new Set([
  "cows",
  "heifers",
  "bulls",
  "herd-sires",
  "prospects",
  "calves",
  "forsale",
  "next-generation",
]);

const MAX_HTML_BYTES = 1_500_000;
const MAX_IMAGE_BYTES = 8_000_000;

export function isAllowedTarget(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".")) return false;
  if (isBlockedHost(host)) return false;

  const path = url.pathname.toLowerCase();
  if (host === "media.hiredhandsoftware.com" && path.startsWith("/photos/")) {
    return /\.(jpe?g|png|webp|gif)$/.test(path);
  }
  if (isRanchLogoPath(path)) return true;

  if (path === "/sitemap.xml") return true;

  const file = path.split("/").filter(Boolean).pop() || "";
  if (
    (file === "default.aspx" || file === "printerfriendlyanimaldetails.aspx") &&
    url.searchParams.has("AnimalID")
  ) {
    return true;
  }

  const segments = path.split("/").filter(Boolean);
  if (segments.length === 1 && LISTINGS.has(segments[0])) return true;
  return false;
}

function isRanchLogoPath(path) {
  const value = String(path || "").toLowerCase();
  if (value.includes("apple-touch-icon")) return true;
  if (!value.includes("/sites/") || !value.includes("/images/")) return false;
  return /logo|brand/.test(value);
}

function isImageTarget(raw) {
  try {
    const url = new URL(raw);
    const path = url.pathname.toLowerCase();
    if (url.hostname.toLowerCase() === "media.hiredhandsoftware.com" && path.startsWith("/photos/")) {
      return /\.(jpe?g|png|webp|gif)$/.test(path);
    }
    return isRanchLogoPath(path);
  } catch {
    return false;
  }
}

// Hired Hand pages often resolve a ranch logo as http:// even when https works.
export function upgradeImageUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return String(raw || "");
  }
  if (url.protocol !== "http:") return url.toString();
  url.protocol = "https:";
  const secure = url.toString();
  return isImageTarget(secure) ? secure : String(raw || "");
}

// `?url=` is an animal page. `?image=` and `/image?url=` are a photo or ranch logo.
export function resolveRequestTarget(requestUrl) {
  const imageParam = requestUrl.searchParams.get("image");
  const urlParam = requestUrl.searchParams.get("url");
  const imageRoute = requestUrl.pathname === "/image" || (!urlParam && Boolean(imageParam));
  const target = upgradeImageUrl(urlParam || imageParam || "");
  return { target, imageRoute };
}

function isBlockedHost(host) {
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  if (host.includes(":")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return false;
}

function corsHeaders(extra) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    ...extra,
  };
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    }),
  });
}

async function readCapped(response, maxBytes) {
  const declared = Number(response.headers.get("content-length") || "0");
  if (declared > maxBytes) {
    throw new Error("too large");
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const parts = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function looksLikeHiredHand(text) {
  return /hiredhandsoftware|pagemodule_AnimalDetail|AnimalID=|amsweb/i.test(text);
}

export default {
  async fetch(request, env, ctx) {
    const started = Date.now();
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method !== "GET") {
      return json(405, { error: "This proxy only accepts GET." });
    }

    const requestUrl = new URL(request.url);
    const resolved = resolveRequestTarget(requestUrl);
    const target = resolved.target;
    const imageRoute = resolved.imageRoute;
    if (!target) {
      return json(400, {
        error: "Pass a public Hired Hand url. Example: /?url=https://www.blueduckfarmtx.com/Default.aspx?AnimalID=…",
      });
    }
    if (!isAllowedTarget(target) || (imageRoute && !isImageTarget(target))) {
      return json(403, {
        error: imageRoute
          ? "That URL is not a Hired Hand animal photo or ranch logo this proxy will fetch."
          : "That URL is not a public Hired Hand animal page, herd listing, sitemap, or photo this proxy will fetch.",
      });
    }

    let upstream;
    try {
      upstream = await fetch(target, {
        method: "GET",
        redirect: "follow",
        headers: {
          Accept: "*/*",
          "User-Agent": "BlueDuckHornPredictor/1.0 (+https://www.blueduckfarmtx.com)",
        },
        signal: AbortSignal.timeout(12000),
      });
    } catch (error) {
      console.error(JSON.stringify({
        message: "proxy failed",
        error: error instanceof Error ? error.message : String(error),
      }));
      return json(502, { error: "Hired Hand did not answer." });
    }

    let finalUrl;
    try {
      finalUrl = new URL(upstream.url);
    } catch {
      return json(502, { error: "Hired Hand returned an unusable address." });
    }
    if (!isAllowedTarget(finalUrl.toString())) {
      console.error(JSON.stringify({
        message: "proxy blocked redirect",
        host: finalUrl.hostname,
        path: finalUrl.pathname,
      }));
      return json(502, { error: "Hired Hand redirected somewhere this proxy will not return." });
    }

    const contentType = upstream.headers.get("content-type") || "";
    const isImage = contentType.toLowerCase().startsWith("image/");
    if (!upstream.ok) {
      console.log(JSON.stringify({
        message: "proxy upstream status",
        host: finalUrl.hostname,
        path: finalUrl.pathname,
        status: upstream.status,
        ms: Date.now() - started,
      }));
      return json(502, { error: `Hired Hand returned ${upstream.status}.` });
    }

    try {
      const bytes = await readCapped(upstream, isImage ? MAX_IMAGE_BYTES : MAX_HTML_BYTES);
      if (isImage) {
        console.log(JSON.stringify({
          message: "proxy",
          host: finalUrl.hostname,
          path: finalUrl.pathname,
          status: upstream.status,
          bytes: bytes.byteLength,
          ms: Date.now() - started,
        }));
        return new Response(bytes, {
          status: 200,
          headers: corsHeaders({
            "Content-Type": contentType.split(";")[0],
            "Cache-Control": "public, max-age=86400",
          }),
        });
      }

      const text = new TextDecoder("utf-8").decode(bytes);
      if (!looksLikeHiredHand(text)) {
        return json(422, { error: "That page did not look like a Hired Hand animal site." });
      }
      const payload = animalPayload(text, finalUrl.toString());
      if (!payload.name && !payload.pedigree.sire && payload.latestTtt == null) {
        return json(422, { error: "That page did not include an animal name, pedigree, or tip-to-tip." });
      }
      console.log(JSON.stringify({
        message: "animal",
        host: finalUrl.hostname,
        path: finalUrl.pathname,
        status: upstream.status,
        hasPhoto: Boolean(payload.photoUrl),
        hasTape: payload.latestTtt != null,
        ms: Date.now() - started,
      }));
      return json(200, payload);
    } catch (error) {
      const tooLarge = error instanceof Error && error.message === "too large";
      console.error(JSON.stringify({
        message: "proxy failed",
        host: finalUrl.hostname,
        path: finalUrl.pathname,
        error: error instanceof Error ? error.message : String(error),
      }));
      return json(tooLarge ? 413 : 502, {
        error: tooLarge ? "That Hired Hand response was too large." : "Could not read the Hired Hand response.",
      });
    }
  },
};
