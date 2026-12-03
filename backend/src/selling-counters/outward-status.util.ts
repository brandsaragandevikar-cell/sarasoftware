import { CounterOutwardItemStatus, CounterOutwardStatus } from '@prisma/client';

/**
 * Derives SellingCounterOutwardVoucher status deterministically from its piece-wise item statuses.
 */
export function deriveCounterOutwardStatus(
  items: Array<{ item_status: CounterOutwardItemStatus }>,
): CounterOutwardStatus {
  const hasOpen = items.some(
    (i) =>
      i.item_status === CounterOutwardItemStatus.WITH_CASHIER ||
      i.item_status === CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
  );
  const hasBilled = items.some((i) => i.item_status === CounterOutwardItemStatus.BILLED);
  const hasReturnRequested = items.some(
    (i) => i.item_status === CounterOutwardItemStatus.RETURN_REQUESTED,
  );
  const hasReturned = items.some((i) => i.item_status === CounterOutwardItemStatus.RETURNED);

  if (hasOpen) {
    return hasBilled ? CounterOutwardStatus.PARTIALLY_BILLED : CounterOutwardStatus.HANDED_OVER;
  }
  if (hasReturnRequested) {
    return CounterOutwardStatus.RETURN_REQUESTED;
  }
  if (hasBilled && hasReturned) {
    return CounterOutwardStatus.PARTIALLY_RETURNED;
  }
  if (hasBilled) {
    return CounterOutwardStatus.BILLED;
  }
  if (hasReturned) {
    return CounterOutwardStatus.RETURNED;
  }
  return CounterOutwardStatus.HANDED_OVER;
}
