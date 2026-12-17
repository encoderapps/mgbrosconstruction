import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  changeOrderApprovalStatus,
  clearChangeOrderApprovalStatuses,
  loadChangeOrderApprovalStatuses,
  rememberChangeOrderApprovalStatus,
} from '../src/services/changeOrderApprovalStore';
import { changeOrderStage } from '../src/utils/changeOrder';

// An in-memory AsyncStorage (v3 ships no Jest mock).
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    },
  };
});

const flush = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0));

describe('changeOrderApprovalStore', () => {
  it('keeps a submitted Draft pending approval after the app restarts', async () => {
    rememberChangeOrderApprovalStatus('co1', 'Pending');
    await flush();

    // A restart: memory is empty until the saved statuses are read.
    clearChangeOrderApprovalStatuses();
    expect(changeOrderStage({ id: 'co1', status: 'Draft' })).toBe('draft');
    await loadChangeOrderApprovalStatuses();
    expect(changeOrderApprovalStatus('co1')).toBe('Pending');
    expect(changeOrderStage({ id: 'co1', status: 'Draft' })).toBe('pendingApproval');
  });

  it('never drops saved statuses when one is remembered before they are read', async () => {
    clearChangeOrderApprovalStatuses();
    rememberChangeOrderApprovalStatus('co2', 'Approved');
    await flush();
    await flush();

    clearChangeOrderApprovalStatuses();
    await loadChangeOrderApprovalStatuses();
    expect(changeOrderApprovalStatus('co1')).toBe('Pending');
    expect(changeOrderApprovalStatus('co2')).toBe('Approved');
  });

  it('starts empty when nothing saved can be read', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
    clearChangeOrderApprovalStatuses();
    await expect(loadChangeOrderApprovalStatuses()).resolves.toBeUndefined();
    expect(changeOrderApprovalStatus('co1')).toBe('');
  });
});
