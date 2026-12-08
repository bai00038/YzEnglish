// One place to schedule the campaign. Production stays off until the launch batch.
export const SUPPORTER_OFFER = {
  enabled: import.meta.env.VITE_SUPPORTER_OFFER_ENABLED === 'true' || (import.meta.env.MODE === 'staging' && import.meta.env.VITE_SUPPORTER_OFFER_ENABLED !== 'false'),
  id: import.meta.env.VITE_SUPPORTER_OFFER_ID || 'first-supporters-20261205',
  startsAt: import.meta.env.VITE_SUPPORTER_OFFER_STARTS_AT || '2026-12-05T00:00:00-05:00',
  endsAt: import.meta.env.VITE_SUPPORTER_OFFER_ENDS_AT || '2026-12-08T00:00:00-05:00',
  timeZone: 'America/Toronto',
  code: 'YZ20',
} as const;

export type SupporterOffer = { enabled: boolean; id: string; startsAt: string; endsAt: string; timeZone: string; code: string };
export function isOfferActive(offer: SupporterOffer, now = Date.now()) {
  return offer.enabled && now >= Date.parse(offer.startsAt) && now < Date.parse(offer.endsAt);
}
export function offerDates(offer: SupporterOffer) {
  const date = new Intl.DateTimeFormat('zh-CN', { timeZone: offer.timeZone, month: 'numeric', day: 'numeric' });
  const label = (time: number) => {
    const parts = date.formatToParts(new Date(time));
    return `${parts.find(p => p.type === 'month')?.value}月${parts.find(p => p.type === 'day')?.value}日`;
  };
  return { range: `${label(Date.parse(offer.startsAt))}—${label(Date.parse(offer.endsAt) - 1)}`,
    deadline: label(Date.parse(offer.endsAt) - 1) };
}
export function offerDismissalKey(offer: SupporterOffer) {
  return `yz_offer_dismissed:${offer.id}:${offer.startsAt}:${offer.endsAt}`;
}
