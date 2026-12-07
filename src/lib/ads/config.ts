export const ADSENSE_PUBLISHER_ID = "ca-pub-1468602529103450";

export function configuredCmpId(env: Record<string, string | undefined>): number | null {
  const cmpId = env.ADSENSE_CMP_ID;
  return env.CHATNET_ADSENSE_ENABLED === "true" && cmpId && /^[1-9][0-9]{0,4}$/.test(cmpId) ? Number(cmpId) : null;
}
