import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptSecret, EncryptionError, encryptSecret, parseEncryptionKey } from './crypto.service.js'

const HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
const OTHER_HEX_KEY = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210'
const BASE64_KEY = randomBytes(32).toString('base64')

describe('crypto.service (caja blanca)', () => {
  it('acepta clave hex de 64 caracteres y clave base64 de 32 bytes', () => {
    expect(parseEncryptionKey(HEX_KEY)).toHaveLength(32)
    expect(parseEncryptionKey(BASE64_KEY)).toHaveLength(32)
  })

  it('rechaza clave vacía o con longitud inválida', () => {
    expect(() => parseEncryptionKey('')).toThrow(EncryptionError)
    expect(() => parseEncryptionKey('   ')).toThrow(EncryptionError)
    expect(() => parseEncryptionKey('1234')).toThrow(EncryptionError)
  })

  it('cifra con IV aleatorio y descifra el texto original sin exponerlo en el cifrado', () => {
    const secret = 'https://aulavirtual.ug.edu.ec/calendar/export_execute.php?authtoken=SECRETO'
    const c1 = encryptSecret(secret, HEX_KEY)
    const c2 = encryptSecret(secret, HEX_KEY)

    expect(c1).not.toBe(c2)
    expect(c1).not.toContain('SECRETO')
    expect(c1).not.toContain('aulavirtual')
    expect(decryptSecret(c1, HEX_KEY)).toBe(secret)
    expect(decryptSecret(c2, HEX_KEY)).toBe(secret)
  })

  it('funciona también con clave base64', () => {
    const encrypted = encryptSecret('valor-secreto', BASE64_KEY)
    expect(decryptSecret(encrypted, BASE64_KEY)).toBe('valor-secreto')
  })

  it('falla al descifrar con clave incorrecta, formato inválido o datos alterados', () => {
    const encrypted = encryptSecret('secreto', HEX_KEY)

    expect(() => decryptSecret(encrypted, OTHER_HEX_KEY)).toThrow(EncryptionError)
    expect(() => decryptSecret('formato-malo', HEX_KEY)).toThrow(EncryptionError)
    expect(() => decryptSecret('v1:aa:bb:cc', HEX_KEY)).toThrow(EncryptionError)

    const parts = encrypted.split(':')
    parts[3] = Buffer.from('alterado').toString('base64')
    expect(() => decryptSecret(parts.join(':'), HEX_KEY)).toThrow(EncryptionError)
  })
})
