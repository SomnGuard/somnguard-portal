import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearTokens,
  clearUser,
  getAccessToken,
  getRefreshToken,
  getUser,
  hydrateMemoryFromStorage,
  setTokens,
  setUser,
} from './secureStorage'

describe('secure browser storage', () => {
  beforeEach(() => {
    localStorage.clear()
    clearTokens()
    clearUser()
    vi.restoreAllMocks()
  })

  it('keeps access tokens in memory and never returns refresh tokens', () => {
    setTokens('access-1', 'refresh-1')
    expect(getAccessToken()).toBe('access-1')
    expect(getRefreshToken()).toBeNull()
    expect(localStorage.getItem('somnguard_token')).toBeNull()
    expect(localStorage.getItem('somnguard_refresh_token')).toBeNull()
    setTokens(undefined, 'ignored-refresh')
    expect(getAccessToken()).toBe('access-1')
    clearTokens()
    expect(getAccessToken()).toBeNull()
  })

  it('removes legacy token keys during hydration', () => {
    localStorage.setItem('somnguard_token', 'old-access')
    localStorage.setItem('somnguard_refresh_token', 'old-refresh')
    setTokens('current')
    hydrateMemoryFromStorage()
    expect(getAccessToken()).toBeNull()
    expect(localStorage.getItem('somnguard_token')).toBeNull()
    expect(localStorage.getItem('somnguard_refresh_token')).toBeNull()
  })

  it('persists only safe user metadata and strips legacy secrets on read', () => {
    setUser({ id: 'u1', name: 'Ana', token: 'secret', refreshToken: 'refresh-secret' })
    expect(getUser()).toEqual({ id: 'u1', name: 'Ana' })
    expect(localStorage.getItem('somnguard_user')).not.toContain('secret')
    localStorage.setItem('somnguard_user', JSON.stringify({ id: 'u2', token: 'legacy' }))
    expect(getUser()).toEqual({ id: 'u2' })
    expect(localStorage.getItem('somnguard_user')).toBe(JSON.stringify({ id: 'u2' }))
  })

  it('handles malformed storage and removes stored profile', () => {
    localStorage.setItem('somnguard_user', '{')
    expect(getUser()).toBeNull()
    localStorage.setItem('somnguard_user', JSON.stringify({ id: 'u3' }))
    clearUser()
    expect(localStorage.getItem('somnguard_user')).toBeNull()
  })

  it('does not throw when browser storage rejects access', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied') })
    expect(() => setUser({ id: 'u4' })).not.toThrow()
    expect(() => setTokens('token')).not.toThrow()
    expect(() => clearUser()).not.toThrow()
    expect(() => hydrateMemoryFromStorage()).not.toThrow()
  })
})
