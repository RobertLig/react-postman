import { proxyPhoton } from "../functions/_shared/photon";

class TestResponse {
  constructor(body, options) {
    this.body = body;
    this.status = options.status;
    this.headers = options.headers;
  }

  async json() {
    return JSON.parse(this.body);
  }
}

const originalResponse = global.Response;

beforeEach(() => {
  global.Response = TestResponse;
  global.fetch = jest.fn();
});

afterEach(() => {
  global.Response = originalResponse;
  jest.restoreAllMocks();
});

test("proxies search to Photon with a fixed result limit and supported language", async () => {
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({ features: [] }),
  });

  const response = await proxyPhoton(
    { method: "GET", url: "https://wayline.example/geocoding?q=Rome&limit=100&lang=fr" },
    {},
    "/api",
  );
  const upstreamUrl = new URL(global.fetch.mock.calls[0][0]);

  expect(upstreamUrl.origin).toBe("https://photon.komoot.io");
  expect(upstreamUrl.pathname).toBe("/api");
  expect(upstreamUrl.searchParams.get("q")).toBe("Rome");
  expect(upstreamUrl.searchParams.get("limit")).toBe("6");
  expect(upstreamUrl.searchParams.get("lang")).toBe("fr");
  expect(response.status).toBe(200);
});

test("rejects invalid coordinates before contacting Photon", async () => {
  const response = await proxyPhoton(
    { method: "GET", url: "https://wayline.example/geocoding/reverse?lat=91&lon=0" },
    {},
    "/reverse",
  );

  expect(response.status).toBe(400);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("reports Photon upstream failures from Cloudflare", async () => {
  global.fetch.mockResolvedValue({ ok: false, status: 403 });

  const response = await proxyPhoton(
    { method: "GET", url: "https://wayline.example/geocoding?q=Rome" },
    {},
    "/api",
  );

  expect(response.status).toBe(502);
  await expect(response.json()).resolves.toEqual({ error: "Location provider returned 403." });
});
