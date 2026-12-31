export type AvailabilityTone = "available" | "unavailable" | "preorder" | "unknown";
export function decodeAvailabilityLabel(value: string): string;
export function normalizeAvailabilityLabel(value: string): string;
export function getAvailabilityTone(value: string | null | undefined): AvailabilityTone;
export function mapAvailabilityToSchema(value: string | null | undefined): string | undefined;
export function compareOfferCurrencies(left?: string | null, right?: string | null): number;

export interface Offer {
  seller: string;
  latestPrice: number | null;
  currency?: string | null;
  availabilityLabel?: string | null;
  url?: string | null;
}
export function isSellerAvailable(seller: Offer): boolean;
export function rankedOffers<T extends Offer>(sellers: T[]): T[];
