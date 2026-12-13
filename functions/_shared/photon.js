const allowedLanguages = new Set(["de", "en", "fr"]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    },
  });
}

function getPhotonUrl(path, requestUrl, env) {
  const base = new URL(env.PHOTON_API_URL || "https://photon.komoot.io");
  if (base.protocol !== "https:") {
    throw new Error("PHOTON_API_URL must use HTTPS.");
  }
  base.pathname = path;
  base.search = "";

  const incoming = new URL(requestUrl);
  for (const key of path === "/api" ? ["q"] : ["lat", "lon"]) {
    const value = incoming.searchParams.get(key);
    if (value !== null) base.searchParams.set(key, value);
  }
  if (path === "/api") base.searchParams.set("limit", "6");

  const language = incoming.searchParams.get("lang");
  base.searchParams.set("lang", allowedLanguages.has(language) ? language : "default");
  return base;
}

export async function proxyPhoton(request, env, path) {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);

  const incoming = new URL(request.url);
  if (path === "/api") {
    const query = incoming.searchParams.get("q");
    if (!query || !query.trim() || query.length > 120) {
      return jsonResponse({ error: "A search query of 1–120 characters is required." }, 400);
    }
  } else {
    const latitude = Number(incoming.searchParams.get("lat"));
    const longitude = Number(incoming.searchParams.get("lon"));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return jsonResponse({ error: "Valid latitude and longitude are required." }, 400);
    }
  }

  let upstream;
  try {
    const options = { headers: { Accept: "application/json" } };
    if (typeof AbortSignal.timeout === "function") {
      options.signal = AbortSignal.timeout(5000);
    }
    upstream = await fetch(getPhotonUrl(path, request.url, env), options);
  } catch {
    return jsonResponse({ error: "Location provider is unavailable from Cloudflare." }, 502);
  }

  if (!upstream.ok) {
    return jsonResponse({ error: `Location provider returned ${upstream.status}.` }, 502);
  }

  try {
    return jsonResponse(await upstream.json());
  } catch {
    return jsonResponse({ error: "Location provider returned an invalid response." }, 502);
  }
}
