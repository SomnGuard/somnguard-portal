import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  metrics: vi.fn(),
  summary: vi.fn(),
  timeline: vi.fn(),
  report: vi.fn(),
  catalog: vi.fn(),
  download: vi.fn(),
  toast: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../api/analytics.api', () => ({
  getAnalyticsMetricsApi: mocks.metrics,
  getAnalyticsSummaryApi: mocks.summary,
  getAnalyticsTimelineApi: mocks.timeline,
  getAnalyticsReportApi: mocks.report,
}));
vi.mock('../../../app/router/paths', () => ({ hasPermission: () => true }));
vi.mock('../../auth/model/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../../security/api/catalogs.api', () => ({ listCatalogApi: mocks.catalog }));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));
vi.mock('../api/analytics-pdf', () => ({ downloadAnalyticsPdf: mocks.download }));

import { AnalyticsPage } from './AnalyticsPage';

const metrics = {
  range: { from: '2026-11-27T00:00:00Z', to: '2026-11-28T23:59:00Z' },
  scope: { adminView: true, deviceCount: 2 },
  totalEvents: 3,
  byType: [{ code: 'EV-SOM-01', name: 'Parpadeo', count: 2 }],
  bySeverity: [{ code: 'warning', name: 'Advertencia', count: 2 }],
  byCategory: [{ name: 'Atención', count: 3 }],
  byDay: [{ date: '2026-11-28', count: 3 }],
  firstEventAt: '2026-11-27T08:00:00Z',
  lastEventAt: '2026-11-28T10:00:00Z',
  offlineSync: { offlineCount: 1, total: 3, ratio: 1 / 3 },
  severityPriorityAvg: 2,
  severityPriorityNote: 'Prioridad calculada',
  eventSpan: { note: 'Actividad registrada en dos días.' },
};

const timeline = {
  data: [{ id: 'e-1', occurredAt: '2026-11-28T10:00:00Z', eventTypeName: 'Parpadeo anómalo', categoryName: 'Atención', deviceId: 'device-1', severityCode: 'warning', severityName: 'Advertencia', hasEvidence: false }],
  pagination: { page: 1, pageSize: 15, totalItems: 3, totalPages: 2 },
};

function setAdmin(isAdmin: boolean) {
  mocks.useAuth.mockReturnValue({ user: { id: 'u-1', roles: isAdmin ? ['ADMIN'] : ['USER'] } });
}

describe('AnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAdmin(true);
    mocks.metrics.mockResolvedValue(metrics);
    mocks.summary.mockResolvedValue({ ...metrics, topTypes: metrics.byType, trend: { previousTotal: 2, currentTotal: 3, delta: 1, percentChange: 50 } });
    mocks.timeline.mockResolvedValue(timeline);
    mocks.report.mockResolvedValue({ metrics, summary: { ...metrics, topTypes: metrics.byType }, recentEvents: [] });
    mocks.catalog.mockResolvedValue([
      { id: 'type-1', name: 'Parpadeo', code: 'EV-SOM-01', isActive: true },
      { id: 'inactive', name: 'Inactivo', code: 'EV-OLD', isActive: false },
      { name: 'Sin identificador', code: 'EV-NO-ID', isActive: true },
    ]);
  });

  it('loads the administrative metrics, filters and event list, then downloads a PDF', async () => {
    render(<AnalyticsPage />);

    expect(await screen.findByText('Parpadeo anómalo')).toBeTruthy();
    expect(screen.getByText('Vista administrativa')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Eventos por día' })).toBeTruthy();
    expect(screen.getByText('Actividad registrada en dos días.')).toBeTruthy();
    expect(screen.getByLabelText('Dispositivo')).toBeTruthy();
    expect(await screen.findByRole('option', { name: 'Parpadeo' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Inactivo' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Severidad'), { target: { value: 'warning' } });
    await waitFor(() => expect(mocks.timeline).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'warning', page: 1, pageSize: 15 })));

    fireEvent.click(screen.getByRole('button', { name: 'Descargar reporte PDF' }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledOnce());
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reporte descargado', type: 'success' }));
  });

  it('does not request data for a reversed date range and hides admin-only filters for users', async () => {
    setAdmin(false);
    render(<AnalyticsPage />);
    expect(await screen.findByText('Parpadeo anómalo')).toBeTruthy();
    expect(screen.queryByLabelText('Dispositivo')).toBeNull();

    const callsBefore = mocks.metrics.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2030-01-01T00:00' } });
    expect((await screen.findByRole('alert')).textContent).toContain('La fecha inicial debe ser anterior a la fecha final.');
    await waitFor(() => expect(mocks.metrics).toHaveBeenCalledTimes(callsBefore));
  });

  it('shows an API error and an event-type catalog error without crashing', async () => {
    mocks.metrics.mockRejectedValueOnce(new Error('service unavailable'));
    mocks.catalog.mockRejectedValueOnce(new Error('catalog unavailable'));
    render(<AnalyticsPage />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toContain('No se pudo cargar el catálogo de tipos.');
    expect(screen.getByText('Sin actividad en el periodo seleccionado.')).toBeTruthy();
  });
});
