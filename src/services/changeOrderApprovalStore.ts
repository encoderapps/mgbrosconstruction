import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../constants/storageKeys';

/*
 * The approval status ("Pending", "Approved", "Rejected") of each change order.
 * Requesting approval leaves a change order's status as "Draft" and only sets
 * its approval status to "Pending", so this is what tells a submitted Draft
 * from one that hasn't been submitted. Only the submit-for-approval response
 * sends it today (the list and detail APIs don't), so it's also saved on the
 * device, to survive an app restart. Filled from the submit-for-approval
 * response and from any API that sends an approvalStatus.
 */
const approvalStatusById = new Map<string, string>();
let loading: Promise<void> | null = null;

function save(): void {
  // After the saved ones are read in, so writing never drops them.
  loadChangeOrderApprovalStatuses()
    .then(() =>
      AsyncStorage.setItem(
        STORAGE_KEYS.CHANGE_ORDER_APPROVAL_STATUSES,
        JSON.stringify(Object.fromEntries(approvalStatusById)),
      ),
    )
    // Losing it only shows a submitted Draft as a Draft again.
    .catch(() => undefined);
}

/**
 * Reads the approval statuses saved on the device (once; later calls return
 * the same promise). Never rejects. Call before working out change orders'
 * stages from a fresh API response.
 */
export function loadChangeOrderApprovalStatuses(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEYS.CHANGE_ORDER_APPROVAL_STATUSES);
        const parsed: unknown = stored ? JSON.parse(stored) : null;
        if (parsed && typeof parsed === 'object') {
          for (const [id, status] of Object.entries(parsed as Record<string, unknown>)) {
            // One remembered since the app started is newer than the saved one.
            if (typeof status === 'string' && status.trim() && !approvalStatusById.has(id)) {
              approvalStatusById.set(id, status.trim());
            }
          }
        }
      } catch {
        // Nothing saved, or unreadable: start empty.
      }
    })();
  }
  return loading;
}

export function rememberChangeOrderApprovalStatus(
  changeOrderId: string | null | undefined,
  approvalStatus: string | null | undefined,
): void {
  const trimmed = approvalStatus?.trim();
  if (changeOrderId && trimmed && approvalStatusById.get(changeOrderId) !== trimmed) {
    approvalStatusById.set(changeOrderId, trimmed);
    save();
  }
}

/** The approval status remembered for a change order, or '' when none. */
export function changeOrderApprovalStatus(changeOrderId: string | null | undefined): string {
  return (changeOrderId && approvalStatusById.get(changeOrderId)) || '';
}

/** For tests: forgets them in memory (not on the device) and reads the device again on the next load. */
export function clearChangeOrderApprovalStatuses(): void {
  approvalStatusById.clear();
  loading = null;
}
