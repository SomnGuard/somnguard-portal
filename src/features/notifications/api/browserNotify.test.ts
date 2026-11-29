import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dismissPermissionBanner,
  getBrowserNotifyPermission,
  isBrowserNotifySupported,
  isPermissionBannerDismissed,
  requestBrowserNotifyPermission,
  showBrowserNotification,
} from './browserNotify';

class MockNotification {
  static permission: NotificationPermission = 'granted';
  static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
  static instances: MockNotification[] = [];
  onclick: ((this: Notification, ev: Event) => unknown) | null = null;
  close = vi.fn();
  readonly title: string;
  readonly options?: NotificationOptions;

  constructor(title: string, options?: NotificationOptions) {
    this.title = title;
    this.options = options;
    MockNotification.instances.push(this);
  }
}

describe('browser notification helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    MockNotification.permission = 'granted';
    MockNotification.requestPermission.mockReset().mockResolvedValue('granted');
    MockNotification.instances = [];
  });

  it('reports unsupported browsers and skips native notifications', () => {
    vi.stubGlobal('Notification', undefined);
    Reflect.deleteProperty(window, 'Notification');
    expect(isBrowserNotifySupported()).toBe(false);
    expect(getBrowserNotifyPermission()).toBe('unsupported');
    showBrowserNotification({ id: 'n-1', title: 'Alert', message: 'Eyes closed' } as never);
  });

  it('reads permission and requests it, falling back when the browser rejects', async () => {
    vi.stubGlobal('Notification', MockNotification);
    expect(isBrowserNotifySupported()).toBe(true);
    expect(getBrowserNotifyPermission()).toBe('granted');
    await expect(requestBrowserNotifyPermission()).resolves.toBe('granted');
    MockNotification.requestPermission.mockRejectedValueOnce(new Error('blocked'));
    await expect(requestBrowserNotifyPermission()).resolves.toBe('granted');
  });

  it('persists a dismissed permission banner', () => {
    expect(isPermissionBannerDismissed()).toBe(false);
    dismissPermissionBanner();
    expect(isPermissionBannerDismissed()).toBe(true);
  });

  it('creates an OS notification with a fallback title and opens alerts on click', () => {
    vi.stubGlobal('Notification', MockNotification);
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
    const dispatch = vi.spyOn(window, 'dispatchEvent');
    showBrowserNotification({ id: 'n-2', title: '', message: 'Driver alert' } as never);

    const notification = MockNotification.instances[0];
    expect(notification.title).toBe('SomnGuard');
    expect(notification.options).toEqual({ body: 'Driver alert', tag: 'somnguard-n-2' });
    notification.onclick?.call(notification as unknown as Notification, new Event('click'));
    expect(focus).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'sg:notifications-open' }));
    expect(notification.close).toHaveBeenCalledOnce();
  });

  it('does not notify when permission is denied and contains constructor errors', () => {
    vi.stubGlobal('Notification', MockNotification);
    MockNotification.permission = 'denied';
    showBrowserNotification({ id: 'n-3', title: 'Alert', message: 'No permission' } as never);
    expect(MockNotification.instances).toHaveLength(0);
    MockNotification.permission = 'granted';
    vi.stubGlobal('Notification', class extends MockNotification {
      constructor(title: string, options?: NotificationOptions) {
        super(title, options);
        throw new Error('permission revoked');
      }
    });
    expect(() => showBrowserNotification({ id: 'n-4', title: 'Alert', message: 'Race' } as never)).not.toThrow();
  });
});
