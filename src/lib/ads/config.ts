export const ADSENSE_PUBLISHER_ID = "ca-pub-1468602529103450";
export type AdPlacement = "blog-list" | "article";
export type AdSenseConfig = {
  enabled: boolean;
  publisherId: string;
  cmpId: number | null;
  slots: Record<AdPlacement, string | null>;
};

export function validSlot(value: string | undefined): string | null {
  return value && /^[0-9]{10}$/.test(value) && !/^0+$/.test(value) ? value : null;
}

export function readAdSenseConfig(env: Record<string, string | undefined>): AdSenseConfig {
  const cmpId = env.ADSENSE_CMP_ID && /^[1-9][0-9]{0,4}$/.test(env.ADSENSE_CMP_ID)
    ? Number(env.ADSENSE_CMP_ID) : null;
  const slots = {
    "blog-list": validSlot(env.ADSENSE_SLOT_BLOG_LIST),
    article: validSlot(env.ADSENSE_SLOT_ARTICLE),
  };
  // Reusing a slot in two placements is an operator error: disable both.
  const values = Object.values(slots);
  for (const placement of Object.keys(slots) as AdPlacement[]) {
    if (slots[placement] && values.filter((value) => value === slots[placement]).length > 1) slots[placement] = null;
  }
  const enabled = env.CHATNET_ADSENSE_ENABLED === "true" && cmpId !== null && Object.values(slots).some(Boolean);
  return { enabled, publisherId: ADSENSE_PUBLISHER_ID, cmpId, slots };
}

export function placementMatchesPath(placement: AdPlacement, pathname: string): boolean {
  if (placement === "blog-list") return pathname === "/blog";
  return /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname);
}
