import { fenceIssue } from "./geo.ts";
import type { EffectiveStatus } from "./model";

export type CampaignStatus = "active" | "paused";

export type CampaignClock = {
  status: CampaignStatus;
  startsAt: string | null;
  expiresAt: string | null;
};

export type CampaignInput = {
  name: string;
  status: CampaignStatus;
  startsAt: string | null;
  expiresAt: string | null;
  pausedMessage: string;
  scheduledMessage: string;
  expiredMessage: string;
  fenceLat: number | null;
  fenceLng: number | null;
  fenceRadiusM: number | null;
};

function tooLong(value: string): boolean {
  return value.trim().length > 240;
}

export function campaignIssue(input: CampaignInput): string | null {
  const name = input.name.trim();
  if (!name) return "Name the campaign.";
  if (name.length > 80) return "The name is too long.";
  if (input.status !== "active" && input.status !== "paused") return "Status is active or paused.";
  if (tooLong(input.pausedMessage) || tooLong(input.scheduledMessage) || tooLong(input.expiredMessage)) {
    return "A state message is too long.";
  }
  const fence = fenceIssue(input.fenceLat, input.fenceLng, input.fenceRadiusM, true);
  if (fence) return fence;
  const start = input.startsAt ? new Date(input.startsAt).getTime() : null;
  const end = input.expiresAt ? new Date(input.expiresAt).getTime() : null;
  if (input.startsAt && (start == null || Number.isNaN(start))) return "Start is not a valid date.";
  if (input.expiresAt && (end == null || Number.isNaN(end))) return "Expiry is not a valid date.";
  if (start != null && end != null && start >= end) return "The start must be before the expiry.";
  return null;
}

/** The sentence a visitor sees when the campaign, not the symbol, is holding the scan. */
export function stateMessage(
  status: EffectiveStatus,
  messages: { paused: string; scheduled: string; expired: string },
): string {
  if (status === "paused") return messages.paused.trim();
  if (status === "scheduled") return messages.scheduled.trim();
  if (status === "expired") return messages.expired.trim();
  return "";
}

/** A member keeps its own archived, expired, or paused state. Otherwise the campaign window applies. */
export function inheritStatus(own: EffectiveStatus, campaign: CampaignClock | null, now = Date.now()): EffectiveStatus {
  if (!campaign) return own;
  if (own === "archived" || own === "expired") return own;
  if (campaign.status === "paused" || own === "paused") return "paused";
  if (campaign.startsAt && new Date(campaign.startsAt).getTime() > now) return "scheduled";
  if (campaign.expiresAt && new Date(campaign.expiresAt).getTime() <= now) return "expired";
  return own;
}
