import "server-only";

/**
 * Encrypts cookie values (AES-256-GCM, Web Crypto). The session cookie holds the
 * user's tokens, so it must not be readable or changeable in the browser.
 * Format: base64url(iv).base64url(ciphertext with tag).
 */
const keys = new Map<string, Promise<CryptoKey>>();

function key(secret: string): Promise<CryptoKey> {
  let found = keys.get(secret);
  if (!found) {
    found = crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(secret))
      .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
    keys.set(secret, found);
  }
  return found;
}

const encode = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");
const decode = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(Buffer.from(text, "base64url"));

export async function seal(value: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(value));
  return `${encode(iv)}.${encode(new Uint8Array(data))}`;
}

/** The value, or undefined when the cookie was changed, sealed with another secret, or is not sealed. */
export async function unseal(sealed: string, secret: string): Promise<string | undefined> {
  const [iv, data] = sealed.split(".");
  if (!iv || !data) return undefined;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv) }, await key(secret), decode(data));
    return new TextDecoder().decode(plain);
  } catch {
    return undefined;
  }
}
