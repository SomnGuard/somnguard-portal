import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsMetrics, AnalyticsReport, AnalyticsSummary } from './analytics.api';
import { downloadAnalyticsPdf } from './analytics-pdf';

const makeReport = (withData: boolean): AnalyticsReport => {
  const metrics: AnalyticsMetrics = {
    range: { from: '2026-11-01', to: '2026-11-28' },
    scope: { adminView: false, deviceCount: 2 },
    totalEvents: withData ? 3 : 0,
    byType: withData ? [{ code: 'EV-SOM-01', name: 'Parpadeo', count: 2 }] : [],
    bySeverity: withData ? [{ code: 'critical', name: 'Crítica', count: 1 }, { code: 'unknown', name: 'Otra', count: 2 }] : [],
    byCategory: withData ? [{ name: 'Atención y conducción con una etiqueta muy extensa', count: 3 }] : [],
    byDay: withData ? [{ date: '2026-11-27', count: 2 }, { date: '2026-11-28', count: 1 }] : [],
    firstEventAt: withData ? '2026-11-27T08:00:00Z' : null,
    lastEventAt: withData ? '2026-11-28T10:30:00Z' : null,
    offlineSync: { offlineCount: withData ? 1 : 0, total: withData ? 3 : 0, ratio: withData ? 1 / 3 : 0 },
    severityPriorityAvg: withData ? 2.5 : null,
    severityPriorityNote: withData ? 'Promedio ordinal' : null,
    eventSpan: { note: withData ? 'Ventana observada' : null },
  };
  const summary: AnalyticsSummary = {
    ...metrics,
    topTypes: metrics.byType,
    trend: withData ? { previousTotal: 1, currentTotal: 3, delta: 2, percentChange: 200 } : null,
  };
  return {
    generatedAt: '2026-11-28T12:00:00Z',
    range: metrics.range,
    scope: metrics.scope,
    metrics,
    summary,
    recentEvents: withData ? [
      { id: 'e-1', occurredAt: '2026-11-28T10:30:00Z', eventTypeName: 'A'.repeat(80), deviceId: 'device-1', severityName: 'Advertencia', hasEvidence: true },
      { id: 'e-2', occurredAt: 'not-a-date', eventTypeCode: 'EV-2', severityCode: 'LOW', hasEvidence: false },
    ] : [],
  };
};

describe('downloadAnalyticsPdf', () => {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:analytics-report');
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T12:00:00Z'));
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('creates a PDF for a populated report and revokes its object URL later', () => {
    downloadAnalyticsPdf(makeReport(true));

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(createObjectURL.mock.calls[0][0]).toMatchObject({ type: 'application/pdf', size: expect.any(Number) });
    expect((createObjectURL.mock.calls[0][0] as Blob).size).toBeGreaterThan(500);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:analytics-report');
  });

  it('creates a valid empty-period PDF when there are no events or dimensions', () => {
    downloadAnalyticsPdf(makeReport(false));
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('application/pdf');
  });
});
