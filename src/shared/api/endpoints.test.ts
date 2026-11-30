import { describe, expect, it } from 'vitest'
import { endpoints, HTTP } from './endpoints'

describe('central API routes', () => {
  it('builds service paths and encodes identifiers', () => {
    expect(endpoints.auth.login).toMatch(/\/auth\/login$/)
    expect(endpoints.devices.detail('unit/a')).toContain('unit%2Fa')
    expect(endpoints.devices.configRefresh('unit/a')).toContain('unit%2Fa/config/refresh')
    expect(endpoints.admin.userRole('user/a', 'role b')).toContain('user%2Fa/roles/role%20b')
    expect(endpoints.catalogs.item('alerts', 'item/a')).toContain('/catalogs/alerts/item%2Fa')
  })

  it('serializes optional query parameters and defaults pagination', () => {
    const events = new URL(endpoints.events.list({ severity: 'warning', from: '2026-11-01', page: 2 }), 'http://localhost')
    expect(events.searchParams.get('severity')).toBe('warning')
    expect(events.searchParams.get('from')).toBe('2026-11-01')
    expect(events.searchParams.get('page')).toBe('2')
    expect(events.searchParams.get('page_size')).toBe('20')
    const metrics = endpoints.analytics.metrics({})
    expect(metrics).toMatch(/\/analytics\/metrics$/)
    expect(HTTP).toEqual({ GET: 'GET', POST: 'POST', PUT: 'PUT', DELETE: 'DELETE', PATCH: 'PATCH' })
  })
})
