// =============================================================================
// services/crypto.service.ts — Cifrado simétrico AES-256-GCM para secretos
// =============================================================================
// Se usa para cifrar la URL de Moodle (que contiene el token personal) antes de
// guardarla en la base de datos. La clave viene únicamente de la variable de
// entorno `MOODLE_ENCRYPTION_KEY` (32 bytes en hex de 64 caracteres o base64).
// -----------------------------------------------------------------------------

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const TAG_LENGTH = 16
const VERSION = 'v1'

export class EncryptionError extends Error {
  constructor(
    message: string,
    public readonly reason: 'missing-key' | 'invalid-key' | 'corrupted-data',
  ) {
    super(message)
  }
}

export function parseEncryptionKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim()
  if (!trimmed) {
    throw new EncryptionError(
      'Falta configurar MOODLE_ENCRYPTION_KEY en el servidor.',
      'missing-key',
    )
  }

  if (/^[0-9a-f]{64}$/i.test(trimmed)) {
    return Buffer.from(trimmed, 'hex')
  }

  const fromBase64 = Buffer.from(trimmed, 'base64')
  if (fromBase64.length === 32 && trimmed.length >= 43) {
    return fromBase64
  }

  throw new EncryptionError(
    'MOODLE_ENCRYPTION_KEY inválida: debe ser una clave de 32 bytes (64 caracteres hex o base64).',
    'invalid-key',
  )
}

export function encryptSecret(plaintext: string, rawKey: string): string {
  const key = parseEncryptionKey(rawKey)
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${VERSION}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

export function decryptSecret(payload: string, rawKey: string): string {
  const key = parseEncryptionKey(rawKey)
  const parts = payload.split(':')
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new EncryptionError('Formato de secreto cifrado inválido.', 'corrupted-data')
  }

  const iv = Buffer.from(parts[1], 'base64')
  const tag = Buffer.from(parts[2], 'base64')
  const ciphertext = Buffer.from(parts[3], 'base64')

  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new EncryptionError('Metadatos de cifrado inválidos.', 'corrupted-data')
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(tag)
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    return decrypted.toString('utf8')
  } catch {
    throw new EncryptionError('No se pudo descifrar el secreto guardado.', 'corrupted-data')
  }
}
