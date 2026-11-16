export type Fence = { lat: number; lng: number; radiusM: number };

const EARTH_M = 6_371_000;

export function fenceIssue(
  lat: number | null,
  lng: number | null,
  radiusM: number | null,
  tracked: boolean,
): string | null {
  const set = [lat, lng, radiusM].filter((value) => value != null).length;
  if (set === 0) return null;
  if (!tracked) return "A fence only works on a tracked symbol.";
  if (set !== 3 || lat == null || lng == null || radiusM == null) return "A fence needs a latitude, a longitude, and a radius.";
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return "Latitude must be between -90 and 90.";
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return "Longitude must be between -180 and 180.";
  if (!Number.isInteger(radiusM) || radiusM < 50 || radiusM > 500_000) return "Radius must be between 50 and 500,000 metres.";
  return null;
}

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function insideFence(point: { lat: number; lng: number }, fence: Fence): boolean {
  return distanceMeters(point, fence) <= fence.radiusM;
}

export function circle(lat: number | null, lng: number | null, radiusM: number | null): Fence | null {
  if (lat == null || lng == null || radiusM == null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isInteger(radiusM)) return null;
  return { lat, lng, radiusM };
}

/** A symbol's own circle wins. Otherwise the campaign circle applies. */
export function activeFence(
  own: { lat: number | null; lng: number | null; radiusM: number | null },
  campaign: { lat: number | null; lng: number | null; radiusM: number | null } | null,
): { fence: Fence; fromCampaign: boolean } | null {
  const mine = circle(own.lat, own.lng, own.radiusM);
  if (mine) return { fence: mine, fromCampaign: false };
  const inherited = campaign ? circle(campaign.lat, campaign.lng, campaign.radiusM) : null;
  return inherited ? { fence: inherited, fromCampaign: true } : null;
}
