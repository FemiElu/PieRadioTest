import { act, renderHook } from '@testing-library/react-native';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import * as Notifications from 'expo-notifications';

jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'test-project' } } } },
}));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: jest.fn() } },
}));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  AndroidImportance: { MAX: 5 },
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
  addNotificationReceivedListener: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
}));

it('removes both subscriptions using the SDK 54 subscription API on unmount', async () => {
  const received = { remove: jest.fn() };
  const response = { remove: jest.fn() };
  jest.mocked(Notifications.addNotificationReceivedListener).mockReturnValue(received);
  jest.mocked(Notifications.addNotificationResponseReceivedListener).mockReturnValue(response);
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const { unmount } = renderHook(() => usePushNotifications());
    await act(async () => {});
    expect(Notifications.addNotificationReceivedListener).toHaveBeenCalledTimes(1);
    expect(Notifications.addNotificationResponseReceivedListener).toHaveBeenCalledTimes(1);
    expect(unmount).not.toThrow();
    expect(received.remove).toHaveBeenCalledTimes(1);
    expect(response.remove).toHaveBeenCalledTimes(1);
  } finally {
    warning.mockRestore();
  }
});
