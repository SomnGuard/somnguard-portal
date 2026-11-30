import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  evidence: vi.fn(),
  lang: 'es' as 'es' | 'en',
}));

vi.mock('../api/events.api', () => ({
  listEventsApi: mocks.list,
  getEventEvidenceApi: mocks.evidence,
}));
vi.mock('../../../shared/i18n/LanguageContext', () => ({
  useLang: () => ({ t: (key: string) => key, lang: mocks.lang }),
}));

import { MyEventsPage } from './MyEventsPage';

const event = (overrides: Record<string, unknown> = {}) => ({
  id: 'event-1',
  deviceId: 'device-1',
  eventTypeCode: 'EV-SOM-02',
  eventTypeName: 'Cierre prolongado de ojos',
  severityCode: 'warning',
  occurredAt: new Date().toISOString(),
  hasEvidence: false,
  isOfflineSync: false,
  ...overrides,
});

function page(data = [event()], pagination = { page: 1, pageSize: 20, totalItems: data.length, totalPages: 1 }) {
  return { data, pagination };
}

function configureList(data = [event()], totalItems = data.length, totalPages = 1) {
  mocks.list.mockImplementation((filters: { severity?: string; page?: number; pageSize?: number }) => {
    if (filters.severity === 'critical') return Promise.resolve(page([], { page: 1, pageSize: 1, totalItems: 2, totalPages: 2 }));
    return Promise.resolve(page(data, { page: filters.page ?? 1, pageSize: filters.pageSize ?? 20, totalItems, totalPages }));
  });
}

describe('MyEventsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.lang = 'es';
    configureList();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:event-image'),
      revokeObjectURL: vi.fn(),
    });
  });

  it('loads and groups events, applies severity/date filters, quick ranges, page size and pagination', async () => {
    const rows = [
      event({ id: 'event-today', eventTypeCode: 'EV-SOM-01', severityCode: 'info' }),
      event({ id: 'event-yesterday', eventTypeCode: 'EV-DIS-01', severityCode: 'high', occurredAt: new Date(Date.now() - 86_400_000).toISOString() }),
      event({ id: 'event-no-date', eventTypeCode: 'EV-CIN-01', severityCode: 'critical', occurredAt: null, hasEvidence: true }),
      event({ id: 'event-unknown', eventTypeCode: 'EV-SYS-02', severityCode: 'mystery', occurredAt: 'bad-date' }),
    ];
    configureList(rows, 257, 13);
    render(<MyEventsPage />);

    expect(await screen.findAllByText('Cierre prolongado de ojos')).toHaveLength(4);
    expect(screen.getAllByText('ev.today')).toHaveLength(2);
    expect(screen.getByText('ev.yesterday')).toBeTruthy();
    expect(screen.getByText('ev.unknownDay')).toBeTruthy();
    expect(screen.getByText(/EV-SYS-02/)).toBeTruthy();
    expect(screen.getByText('257')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'ev.warning' }));
    fireEvent.change(screen.getByLabelText(/ev.from/), { target: { value: '2026-11-27T10:30' } });
    fireEvent.change(screen.getByLabelText(/ev.to/), { target: { value: '2026-11-28T12:45' } });
    fireEvent.click(screen.getByRole('button', { name: 'ev.apply' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ severity: 'warning', from: expect.stringMatching(/[+-]\d\d:\d\d$/), to: expect.stringMatching(/[+-]\d\d:\d\d$/), page: 1 })));

    fireEvent.click(screen.getByRole('button', { name: 'ev.last7' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ severity: 'warning', page: 1, from: expect.any(String) })));
    fireEvent.click(screen.getByRole('button', { name: 'ev.last30' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String) })));
    fireEvent.click(screen.getByRole('button', { name: 'ev.today' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String) })));

    fireEvent.change(screen.getByLabelText('Eventos por página'), { target: { value: '50' } });
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 50 })));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ page: 2 })));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ page: 3 })));
    expect(screen.getByText('…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ page: 4 })));
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ page: 3 })));

    fireEvent.click(screen.getByRole('button', { name: 'ev.clear' }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ severity: undefined, from: undefined, to: undefined, page: 1 })));
  });

  it('shows event details, maps English event names, loads evidence, retries failed evidence and closes with Escape', async () => {
    mocks.lang = 'en';
    configureList([event({ hasEvidence: true, severityCode: 'critical' })]);
    mocks.evidence.mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValue({ blob: new Blob(['image'], { type: 'image/png' }), contentType: 'image/png' });
    render(<MyEventsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle de Prolonged eye closure' }));
    expect(await screen.findByRole('dialog', { name: 'Detalle del evento' })).toBeTruthy();
    expect(await screen.findByText('No se pudo cargar la evidencia.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ev.retry' }));
    expect(await screen.findByRole('img', { name: 'Prolonged eye closure' })).toBeTruthy();
    expect(mocks.evidence).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows empty state and an API error', async () => {
    configureList([]);
    const { rerender } = render(<MyEventsPage />);
    expect(await screen.findByText('ev.empty')).toBeTruthy();

    mocks.list.mockRejectedValue(new Error('offline'));
    rerender(<MyEventsPage key="failed-load" />);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
