import { describe, expect, it } from 'vitest'
import {
  getPasswordStrength,
  isStrongPassword,
  isValidCode,
  isValidEmail,
  isValidFirstName,
  isValidLastName,
  isValidName,
  isValidPhone,
  sanitizeCode,
  sanitizeEmail,
  sanitizeFirstName,
  sanitizeLastName,
  sanitizeName,
  sanitizePasswordNoSpaces,
  sanitizePhone,
  validateForgot,
  validateLogin,
  validateRegister,
  validateRegisterLegacy,
  validateResetPassword,
  validateVerifyCode,
} from './validation'

describe('basic field validation and sanitization', () => {
  it('normalizes and validates emails, including the length boundary', () => {
    expect(isValidEmail('  USER@example.com  ')).toBe(true)
    expect(isValidEmail('bad address')).toBe(false)
    expect(isValidEmail(`${'a'.repeat(41)}@example.com`)).toBe(false)
  })

  it('validates names and phone formatting', () => {
    expect(isValidName(' María José ')).toBe(true)
    expect(isValidFirstName('María')).toBe(true)
    expect(isValidLastName('Rodríguez')).toBe(true)
    expect(isValidName('A1')).toBe(false)
    expect(isValidPhone('+57 (300) 123-4567')).toBe(true)
    expect(isValidPhone('12x')).toBe(false)
  })

  it('sanitizes each supported form value', () => {
    expect(sanitizeName('  Ana  María!  ')).toBe('  Ana  María  ')
    expect(sanitizeFirstName('  Ana  ')).toBe('  Ana  ')
    expect(sanitizeLastName('  De la Cruz  ')).toBe('  De la Cruz  ')
    expect(sanitizeEmail(' USER@EXAMPLE.COM ')).toBe('user@example.com')
    expect(sanitizePhone('+57 (300)-123 4567')).toBe('+57 (300)-123 4567')
    expect(sanitizePasswordNoSpaces('Pass word 1!')).toBe('Password1!')
    expect(sanitizeCode('a1-23 45678')).toBe('123456')
  })

  it('checks password complexity and reports strength states', () => {
    expect(isStrongPassword('Abc123!x')).toBe(true)
    expect(isStrongPassword('Abc 123!x')).toBe(false)
    expect(isStrongPassword('lowercase1!')).toBe(false)
    expect(getPasswordStrength('').level).toBe('')
    expect(getPasswordStrength('a').level).toBe('weak')
    expect(getPasswordStrength('Abcd1234!xyz').level).toBe('strong')
  })
})

describe('auth form validation', () => {
  it('accepts valid login and rejects missing, malformed, and short input', () => {
    expect(validateLogin(' user@example.com ', 'Pass1').valid).toBe(true)
    expect(validateLogin('', '').errors).toHaveProperty('email')
    expect(validateLogin('wrong', 'a b').errors).toMatchObject({ email: expect.any(String), password: expect.any(String) })
    expect(validateLogin('user@example.com', 'abc').errors.password).toBeTruthy()
  })

  it('validates registration fields and legacy adapter', () => {
    const valid = ['Ana', 'María', 'ana@example.com', '+573001234567', 'Strong1!', 'Strong1!'] as const
    expect(validateRegister(...valid).valid).toBe(true)
    const invalid = validateRegister('', '', 'no-email', 'x', 'weak', 'different')
    expect(invalid.valid).toBe(false)
    expect(Object.keys(invalid.errors)).toEqual(expect.arrayContaining(['firstName', 'lastName', 'email', 'phone', 'password', 'confirm']))
    expect(validateRegisterLegacy('Ana María', 'ana@example.com', 'Strong1!', 'Strong1!').errors).toHaveProperty('lastName')
  })

  it('validates forgot-password, verification code, and reset-password states', () => {
    expect(validateForgot('ana@example.com').valid).toBe(true)
    expect(validateForgot('x').valid).toBe(false)
    expect(isValidCode('123456')).toBe(true)
    expect(isValidCode('12345x')).toBe(false)
    expect(validateVerifyCode(' 123456 ').valid).toBe(true)
    expect(validateVerifyCode('123').valid).toBe(false)
    expect(validateResetPassword('123456', 'Strong1!', 'Strong1!').valid).toBe(true)
    expect(validateResetPassword('bad', 'weak', 'other').valid).toBe(false)
    expect(validateResetPassword('', '', '').errors).toMatchObject({ token: expect.any(String), newPassword: expect.any(String), confirm: expect.any(String) })
  })
})
