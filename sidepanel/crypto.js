// Crypto module for secure API key storage using AES-GCM
// Uses Web Crypto API with a key stored in chrome.storage.local

const CRYPTO = (function () {
  const KEY_STORAGE = '_enc_key_v1';
  const ENC_PREFIX = 'ENC:';

  // Generate or retrieve the encryption key
  async function getOrCreateKey() {
    const result = await chrome.storage.local.get([KEY_STORAGE]);
    const stored = result[KEY_STORAGE];

    if (stored && stored.k && stored.iv) {
      // Import existing key
      const rawKey = base64ToBuffer(stored.k);
      return crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    }

    // Generate new key
    const key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );

    // Store the exported key
    const exported = await crypto.subtle.exportKey('raw', key);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    await chrome.storage.local.set({
      [KEY_STORAGE]: {
        k: bufferToBase64(exported),
        iv: bufferToBase64(iv)
      }
    });

    return key;
  }

  // Encrypt plaintext string
  async function encrypt(plaintext) {
    if (!plaintext) return '';
    if (plaintext.startsWith(ENC_PREFIX)) return plaintext; // Already encrypted

    try {
      const key = await getOrCreateKey();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoder = new TextEncoder();
      const data = encoder.encode(plaintext);

      const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        data
      );

      // Store IV + ciphertext together as base64
      const combined = new Uint8Array(iv.length + new Uint8Array(ciphertext).length);
      combined.set(iv);
      combined.set(new Uint8Array(ciphertext), iv.length);

      return ENC_PREFIX + bufferToBase64(combined);
    } catch (e) {
      console.error('Encryption failed:', e);
      return plaintext; // Fallback: store unencrypted
    }
  }

  // Decrypt ciphertext string
  async function decrypt(ciphertext) {
    if (!ciphertext) return '';
    if (!ciphertext.startsWith(ENC_PREFIX)) return ciphertext; // Unencrypted fallback

    try {
      const key = await getOrCreateKey();
      const combined = base64ToBuffer(ciphertext.slice(ENC_PREFIX.length));

      // Extract IV (first 12 bytes) and actual ciphertext
      const iv = combined.slice(0, 12);
      const data = combined.slice(12);

      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        data
      );

      const decoder = new TextDecoder();
      return decoder.decode(decrypted);
    } catch (e) {
      console.error('Decryption failed:', e);
      return '';
    }
  }

  // Encrypt an object with apiKey fields
  async function encryptModel(model) {
    if (!model) return model;
    const encrypted = { ...model };
    if (encrypted.apiKey) {
      encrypted.apiKey = await encrypt(encrypted.apiKey);
    }
    return encrypted;
  }

  // Decrypt an object with apiKey fields
  async function decryptModel(model) {
    if (!model) return model;
    const decrypted = { ...model };
    if (decrypted.apiKey) {
      decrypted.apiKey = await decrypt(decrypted.apiKey);
    }
    return decrypted;
  }

  // Utility: ArrayBuffer to Base64
  function bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  // Utility: Base64 to ArrayBuffer
  function base64ToBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  return {
    encrypt,
    decrypt,
    encryptModel,
    decryptModel
  };
})();