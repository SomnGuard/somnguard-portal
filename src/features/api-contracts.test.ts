import { beforeEach, describe, expect, it, vi } from 'vitest';

const { httpRequest, getAccessToken } = vi.hoisted(() => ({
  httpRequest: vi.fn(),
  getAccessToken: vi.fn(),
}));

vi.mock('../shared/api/client', () => ({ httpRequest }));
vi.mock('../shared/api/secureStorage', () => ({ getAccessToken }));

import * as auth from './auth/api/auth.api';
import * as devices from './device-management/api/devices.api';
import * as deviceConfig from './device-management/api/device-config.api';
import * as notifications from './notifications/api/notifications.api';
import * as events from './user-events/api/events.api';
import * as streaming from './streaming/api/stream.api';
import * as analytics from './analytics/api/analytics.api';
import * as account from './user-device/api/account.api';
import * as rbac from './security/api/admin-rbac.api';
import * as users from './security/api/admin-users.api';
import * as catalogs from './security/api/catalogs.api';
import { ApiError } from '../shared/api/errors';

describe('portal API contracts', () => {
  beforeEach(() => {
    httpRequest.mockReset();
    getAccessToken.mockReset();
    getAccessToken.mockReturnValue('test-token');
  });

  it('normalizes identities, roles, and permission aliases from the auth response', async () => {
    const user = auth.normalizeUser({
      id: 'u-1', firstName: 'Ana', lastName: 'Ríos', role: 'admin',
      features: ['device.config_read', 'user.read'],
    }, 'ana@example.test');
    expect(user).toMatchObject({ id: 'u-1', name: 'Ana Ríos', email: 'ana@example.test', roles: ['ADMIN'] });
    expect(user.permissions).toEqual(expect.arrayContaining(['DEVICE_CONFIG_READ', 'DEVICE_CONFIG', 'USER_READ']));

    httpRequest.mockResolvedValueOnce({ user: { id: 'u-2', role: 'USER', email: 'new@example.test' }, access_token: 'access' });
    expect(await auth.loginApi('new@example.test', 'password')).toMatchObject({ id: 'u-2', roles: ['USER'], token: 'access' });
    httpRequest.mockResolvedValueOnce({ user: { id: 'u-3', roles: ['USER'] }, token: 'registered' });
    expect(await auth.registerApi({ email: 'new@example.test' } as never)).toMatchObject({ id: 'u-3', token: 'registered' });
  });

  it('sends auth verification, recovery, refresh, logout, and reset requests', async () => {
    httpRequest.mockResolvedValue({ message: 'ok' });
    await auth.verifyEmailApi({ code: '123' } as never);
    await auth.forgotPasswordApi('a@example.test');
    await auth.verifyResetCodeApi('123', ' A@EXAMPLE.TEST ');
    expect(httpRequest.mock.calls[2][2]).toEqual({ code: '123', email: 'a@example.test' });
    httpRequest.mockResolvedValueOnce({ access_token: 'refreshed', refresh_token: 'ignored' });
    expect(await auth.refreshApi()).toEqual({ token: 'refreshed' });
    await auth.logoutApi();
    await auth.resetPasswordApi({ token: 'reset', newPassword: 'new-password', email: ' A@EXAMPLE.TEST ' });
    expect(httpRequest.mock.calls.at(-1)?.[2]).toEqual({ token: 'reset', newPassword: 'new-password', email: 'a@example.test' });
  });

  it('normalizes paginated device responses and exercises device actions', async () => {
    httpRequest.mockResolvedValueOnce({
      data: [{ id: 'd-1', serial_number: 'SN-1', firmware_version: '1.2', status: 'ACTIVE', pending_config_update: true }, { serial_number: 'ignored' }],
      pagination: { page: '2', page_size: '5', total_items: '11', total_pages: '3' },
    });
    const page = await devices.listDevicesApi({ page: 2, pageSize: 5 });
    expect(page).toMatchObject({ data: [{ id: 'd-1', serialNumber: 'SN-1', firmwareVersion: '1.2', pendingConfigUpdate: true }], pagination: { page: 2, pageSize: 5, totalItems: 11, totalPages: 3 } });
    httpRequest.mockResolvedValue({ id: 'd-2', serial_number: 'SN-2', firmware_version: '2', status: 'READY' });
    expect(await devices.getDeviceApi('d-2')).toMatchObject({ id: 'd-2', serialNumber: 'SN-2' });
    expect(await devices.updateDeviceApi('d-2', { status: 'ACTIVE' })).toMatchObject({ id: 'd-2' });
    expect(await devices.assignDeviceApi('d-2', 'u-2')).toMatchObject({ id: 'd-2' });
    expect(await devices.unassignDeviceApi('d-2')).toMatchObject({ id: 'd-2' });
    expect(await devices.claimDeviceApi('claim')).toMatchObject({ id: 'd-2' });
    await devices.createDeviceApi({ serialNumber: 'SN-3', firmwareVersion: '3' });
    await devices.rotateDeviceKeyApi('d-2');
    await devices.createProvisioningTokenApi();
    await devices.createProvisioningTokenApi('SN-4');
  });

  it('maps admin user wire fields and covers role, feature, and catalog requests', async () => {
    httpRequest.mockResolvedValueOnce([{ id: 'u-1', first_name: 'Ana', last_name: 'Ríos', is_active: true, roles: [{ id: 'r', code: 'ADMIN', name: 'Admin' }] }]);
    expect(await users.listUsersAdminApi()).toMatchObject([{ id: 'u-1', firstName: 'Ana', lastName: 'Ríos', isActive: true, roles: [{ code: 'ADMIN' }] }]);
    httpRequest.mockResolvedValue({ id: 'u-1', first_name: 'Ana', last_name: 'Ríos', is_active: true });
    await users.getUserAdminApi('u-1');
    await users.createUserAdminApi({ email: 'a@example.test', password: 'x', firstName: 'Ana', lastName: 'Ríos' });
    await users.updateUserAdminApi('u-1', { email: 'a@example.test', firstName: 'Ana', lastName: 'Ríos' });
    await users.deleteUserAdminApi('u-1');
    await rbac.listRolesAdminApi();
    await rbac.createRoleAdminApi({ code: 'USER', name: 'User' });
    await rbac.updateRoleAdminApi('r-1', { code: 'USER', name: 'User' });
    await rbac.deleteRoleAdminApi('r-1');
    await rbac.listFeaturesAdminApi();
    await rbac.createFeatureAdminApi({ moduleId: 'm', code: 'x', name: 'X' });
    await rbac.updateFeatureAdminApi('f', { moduleId: 'm', code: 'x', name: 'X' });
    await rbac.deleteFeatureAdminApi('f');
    await rbac.listModulesAdminApi();
    await rbac.listModuleFeaturesAdminApi('m');
    await rbac.assignRoleFeatureAdminApi('r', 'f');
    await rbac.removeRoleFeatureAdminApi('rf');
    await rbac.assignUserRoleAdminApi('u', 'r');
    await rbac.removeUserRoleAdminApi('u', 'r');
    await catalogs.listCatalogApi('event-types');
    await catalogs.createCatalogItemApi('event-types', { code: 'X' });
    await catalogs.updateCatalogItemApi('event-types', 'x', { name: 'X' });
    await catalogs.deleteCatalogItemApi('event-types', 'x');
  });

  it('maps notification rows, honors missing sessions, and handles unread failures', async () => {
    getAccessToken.mockReturnValueOnce(null);
    expect(await notifications.listNotificationsApi(3, 7)).toMatchObject({ data: [], pagination: { page: 3, pageSize: 7 } });
    getAccessToken.mockReturnValueOnce(null);
    expect(await notifications.getUnreadCountApi()).toBe(0);
    getAccessToken.mockReturnValueOnce('token');
    httpRequest.mockResolvedValueOnce({ data: [{ id: 'n-1', alert_log_id: 'a', retry_count: '2', created_at: 'today' }], pagination: { page_size: 4, total_items: 8, total_pages: 2 } });
    expect(await notifications.listNotificationsApi()).toMatchObject({ data: [{ id: 'n-1', alertLogId: 'a', retryCount: 2 }], pagination: { pageSize: 4, totalItems: 8 } });
    httpRequest.mockResolvedValueOnce({ unread_count: '4' });
    expect(await notifications.getUnreadCountApi()).toBe(4);
    httpRequest.mockRejectedValueOnce(new Error('offline'));
    expect(await notifications.getUnreadCountApi()).toBe(0);
    httpRequest.mockResolvedValue({ id: 'n-2', status: 'READ' });
    await notifications.retryPendingNotificationsApi();
    expect(await notifications.markNotificationReadApi('n-2')).toMatchObject({ id: 'n-2' });
    getAccessToken.mockReturnValueOnce(null);
    expect(await notifications.getPreferencesApi()).toBeNull();
    getAccessToken.mockReturnValueOnce('token');
    httpRequest.mockResolvedValueOnce({ push_enabled: false, email_enabled: true });
    expect(await notifications.getPreferencesApi()).toMatchObject({ pushEnabled: false, emailEnabled: true, inAppEnabled: true });
    httpRequest.mockResolvedValueOnce({ in_app_enabled: false, timezone: 'America/Bogota' });
    expect(await notifications.updatePreferencesApi({ inAppEnabled: false, timezone: 'America/Bogota' })).toMatchObject({ inAppEnabled: false, timezone: 'America/Bogota' });
  });

  it('maps event history and retrieves evidence with or without a bearer token', async () => {
    getAccessToken.mockReturnValueOnce(null);
    expect(await events.listEventsApi({ page: 4, pageSize: 8 })).toMatchObject({ data: [], pagination: { page: 4, pageSize: 8 } });
    getAccessToken.mockReturnValueOnce('token');
    httpRequest.mockResolvedValueOnce({ data: [{ id: 'e-1', event_type: { code: 'EV', name: 'Event' }, severity: { code: 'WARN', priority: 2 }, has_evidence: true }], pagination: { total_items: 1 } });
    expect(await events.listEventsApi({})).toMatchObject({ data: [{ id: 'e-1', eventTypeCode: 'EV', severityPriority: 2, hasEvidence: true }], pagination: { totalItems: 1 } });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['img']), headers: { get: () => 'image/jpeg' } });
    vi.stubGlobal('fetch', fetchMock);
    getAccessToken.mockReturnValue('evidence-token');
    const evidence = await events.getEventEvidenceApi('e-1');
    expect(evidence.contentType).toBe('image/jpeg');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { Accept: '*/*', Authorization: 'Bearer evidence-token' }, credentials: 'include' });
  });

  it('maps streaming responses, handles missing sessions, and checks health states', async () => {
    httpRequest.mockResolvedValueOnce({ data: { session_id: 's-1', room: 'room', token_viewer: 'viewer' } });
    expect(await streaming.startStreamApi('d-1')).toMatchObject({ sessionId: 's-1', deviceId: 'd-1', tokenViewer: 'viewer' });
    getAccessToken.mockReturnValueOnce(null);
    await streaming.stopStreamApi('d-1');
    getAccessToken.mockReturnValueOnce('token');
    await streaming.stopStreamApi('d-1', 's-1');
    httpRequest.mockResolvedValueOnce({ session_id: 's-1', viewer_count: 2 });
    expect(await streaming.getStreamSessionApi('d-1')).toMatchObject({ sessionId: 's-1', viewerCount: 2 });
    httpRequest.mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'No session' }));
    expect(await streaming.getStreamSessionApi('d-1')).toBeNull();
    httpRequest.mockResolvedValueOnce({ status: 'READY', assigned_user_id: 'u-1' });
    expect(await streaming.getStreamDeviceApi('d-1')).toMatchObject({ id: 'd-1', status: 'READY', assignedUserId: 'u-1' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    expect(await streaming.checkBackendHealth()).toEqual({ ok: true, status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await streaming.checkBackendHealth()).toEqual({ ok: false, status: 0 });
    httpRequest.mockResolvedValueOnce({ paused: true });
    expect(await streaming.setDetectionPausedApi('d-1', true)).toBe(true);
    httpRequest.mockResolvedValueOnce({ detection_paused: true });
    expect(await streaming.getDetectionPausedApi('d-1')).toBe(true);
    httpRequest.mockResolvedValueOnce({ data: [{ id: 'd-1', state: 'READY' }, { state: 'ignored' }] });
    expect(await streaming.listDevicesApi()).toEqual([{ id: 'd-1', status: 'READY', assignedUserId: null, lastHeartbeatAt: null }]);
  });

  it('normalizes analytics metrics, summaries, timelines, and reports', async () => {
    httpRequest.mockResolvedValue({});
    expect(await analytics.getAnalyticsMetricsApi({})).toBeDefined();
    expect(await analytics.getAnalyticsSummaryApi({})).toMatchObject({ topTypes: [], trend: null });
    httpRequest.mockResolvedValueOnce({ data: [{ id: 'e-1', event_type: { code: 'EV' } }], pagination: { page_size: 5 } });
    expect(await analytics.getAnalyticsTimelineApi({ page: 2 })).toMatchObject({ data: [{ id: 'e-1' }], pagination: { page: 2, pageSize: 5 } });
    httpRequest.mockResolvedValueOnce({ recent_events: [{ id: 'e-2' }], summary: { top_types: [], trend: null } });
    expect(await analytics.getAnalyticsReportApi({})).toMatchObject({ recentEvents: [{ id: 'e-2' }], summary: { trend: null } });
  });

  it('exercises account and device configuration requests', async () => {
    httpRequest.mockResolvedValue({ id: 'u-1' });
    await account.getMeApi();
    await account.updateMeApi({ firstName: 'Ana' });
    await account.deleteMeApi();
    await account.verifyPasswordApi('password');
    await deviceConfig.getDeviceConfigApi('d-1');
    await deviceConfig.getDeviceConfigStatusApi('d-1');
    await deviceConfig.requestDeviceConfigRefreshApi('d-1');
    expect(httpRequest).toHaveBeenCalledTimes(7);
  });
});
