import { describe, expect, it, vi } from 'vitest'
import { ApiError, getUserMessage, logApiError, mapDetailsToFieldErrors, parseApiError } from './errors'

describe('API error parsing and presentation', () => {
  it('maps structured backend errors and normalizes field details', () => {
    const raw = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        trace_id: 'trace-1',
        details: [
          { field: 'new_password', issue: 'Too short' },
          { field: 'refresh_token', message: 'Expired' },
          { field: 'email', issue: '' },
          { field: '', issue: 'ignored' },
          { field: 'email', issue: 'duplicate' },
        ],
      },
    }
    const error = parseApiError(422, raw)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, code: 'VALIDATION_ERROR', message: 'Invalid request', traceId: 'trace-1', raw })
    expect(mapDetailsToFieldErrors(error.details)).toEqual({ newPassword: 'Too short', refreshToken: 'Expired', email: 'Campo inválido' })
    expect(getUserMessage(error)).toBe('Revisa los datos ingresados. Algunos campos no son válidos.')
  })

  it('uses the single validation issue as the user-facing message', () => {
    const error = parseApiError(400, { error: { code: 'VALIDATION_ERROR', details: [{ field: 'email', issue: 'Correo inválido' }] } })
    expect(getUserMessage(error)).toBe('Correo inválido')
  })

  it('maps HTTP status codes and supports fallback payloads', () => {
    const cases = [[400, 'BAD_REQUEST'], [401, 'UNAUTHORIZED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [409, 'CONFLICT'], [429, 'RATE_LIMIT_EXCEEDED'], [503, 'INTERNAL_ERROR'], [418, 'UNKNOWN_ERROR']] as const
    for (const [status, code] of cases) expect(parseApiError(status, {}).code).toBe(code)
    expect(parseApiError(500, { message: 'Service failed' }).message).toBe('Service failed')
    expect(parseApiError(0, null).message).toContain('0')
    expect(parseApiError(401, { error: { message: 'No code' } }).code).toBe('UNAUTHORIZED')
  })

  it('translates business authentication errors without leaking raw data', () => {
    const error = (message: string) => new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message })
    expect(getUserMessage(error('correo no verificado'))).toContain('no está verificado')
    expect(getUserMessage(error('account suspended'))).toContain('suspendida')
    expect(getUserMessage(error('account locked'))).toContain('bloqueada')
    expect(getUserMessage(error('bad password'))).toContain('incorrectos')
    expect(getUserMessage(new Error('Failed to fetch'))).toContain('No hay conexión')
    expect(getUserMessage(new Error('x'.repeat(200)))).toContain('inesperado')
    expect(getUserMessage('unknown')).toContain('inesperado')
  })

  it('logs useful diagnostics for development support', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'failure', traceId: 'trace-2' })
    logApiError('events', error)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[events] INTERNAL_ERROR (500)'), expect.objectContaining({ trace_id: 'trace-2' }))
  })
})
