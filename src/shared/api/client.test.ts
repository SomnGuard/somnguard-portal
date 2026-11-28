import { beforeEach, describe, expect, it, vi } from 'vitest'
import { httpRequest } from './client'
import { clearTokens, getAccessToken, setTokens } from './secureStorage'

function reply(status: number, body: unknown = null, text?: string): Response {
  const ok = status >= 200 && status < 300
  return {
    status,
    ok,
    json: vi.fn().mockResolvedValue(body),
    text: vi.fn().mockResolvedValue(text ?? (body == null ? '' : JSON.stringify(body))),
  } as unknown as Response
}

describe('httpRequest', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    clearTokens()
  })

  it('sends JSON with credentials and an in-memory bearer token', async () => {
    setTokens('access')
    const fetchMock = vi.fn().mockResolvedValue(reply(200, null, '{"saved":true}'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(httpRequest('/items', 'POST', { name: 'item' })).resolves.toEqual({ saved: true })
    expect(fetchMock).toHaveBeenCalledWith('/items', expect.objectContaining({
      method: 'POST', credentials: 'include', body: '{"name":"item"}',
      headers: expect.objectContaining({ Authorization: 'Bearer access', Accept: 'application/json' }),
    }))
  })

  it('returns null for 204 and empty success bodies, and preserves successful text bodies', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(204))
      .mockResolvedValueOnce(reply(200, null, '  '))
      .mockResolvedValueOnce(reply(200, null, 'accepted'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(httpRequest('/empty', 'DELETE')).resolves.toBeNull()
    await expect(httpRequest('/empty-text', 'GET')).resolves.toBeNull()
    await expect(httpRequest('/text', 'POST')).resolves.toBe('accepted')
  })

  it('logs and throws parsed errors unless their status is silenced', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(400, { error: { code: 'BAD_REQUEST', message: 'invalid' } }))
      .mockResolvedValueOnce(reply(400, { error: { code: 'BAD_REQUEST', message: 'invalid' } }))
    vi.stubGlobal('fetch', fetchMock)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(httpRequest('/items', 'GET')).rejects.toMatchObject({ status: 400, message: 'invalid' })
    await expect(httpRequest('/items', 'GET', null, false, [400])).rejects.toMatchObject({ status: 400 })
    expect(log).toHaveBeenCalledTimes(1)
  })

  it('does not try refresh for authentication endpoints', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(401, { message: 'unauthorized' }))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(httpRequest('/auth/login', 'POST', {})).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('silently refreshes a session and retries a protected request once', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(401, { message: 'expired' }))
      .mockResolvedValueOnce(reply(200, { accessToken: 'renewed' }))
      .mockResolvedValueOnce(reply(200, null, '{"ok":true}'))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(httpRequest('/private', 'GET')).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', credentials: 'include' })
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ headers: expect.objectContaining({ Authorization: 'Bearer renewed' }) })
    expect(getAccessToken()).toBe('renewed')
  })

  it('clears the token and signals session expiry when refresh fails', async () => {
    setTokens('expired')
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(401, { message: 'expired' }))
      .mockResolvedValueOnce(reply(503, { message: 'unavailable' }))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const dispatch = vi.spyOn(window, 'dispatchEvent')

    await expect(httpRequest('/private', 'GET')).rejects.toMatchObject({ status: 401 })
    expect(getAccessToken()).toBeNull()
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:session-expired' }))
  })
})
