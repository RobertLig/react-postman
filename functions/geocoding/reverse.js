import { proxyPhoton } from "../_shared/photon";

export async function onRequest({ request, env }) {
  return proxyPhoton(request, env, "/reverse");
}
