// Binding is optional. Only pre-generated public variants in the delivery bucket may be served.
// Keep in sync with scripts/lib/media-variants.ts in the app repository.
export function variantKey(objectPath, query, webp) {
  const [bucket, ...pieces] = objectPath.split('/');
  if (!['recipe-images', 'learn-images'].includes(bucket) || !pieces.length ||
      !pieces.every(v => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(v)) ||
      !/\.(png|jpe?g|webp)$/i.test(objectPath)) return null;
  const bounded = (field, max) => {
    const n = query.get(field) ?? '';
    return /^[1-9][0-9]{0,3}$/.test(n) && Number(n) <= max;
  };
  if (!bounded('width', 4096) || !bounded('quality', 100)) return null;
  if (query.has('height') ? query.get('resize') !== 'cover' || !bounded('height', 4096)
      : query.get('resize') !== 'contain') return null;
  const canonical = new URLSearchParams();
  for (const name of ['width', 'height', 'resize', 'quality']) {
    if (query.has(name)) canonical.set(name, query.get(name));
  }
  if (canonical.toString() !== query.toString()) return null;
  const key = 'public/v1/' + objectPath + '/' + canonical + (webp ? '.webp' : '.png');
  return key.length <= 1024 ? key : null;
}

// Never send a 200 until the complete R2 body is available. Bound the temporary
// buffer per image and across concurrent reads in this Worker isolate.
const maxImageBytes = 8 * 1024 * 1024;
let readingBytes = 0;

export async function deliveryResponse(bucket, key, timeoutMs = 1500) {
  if (!key || !bucket) return null;
  let timer, reader, expired = false;
  const cancel = () => reader?.cancel().catch(() => {});
  try {
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => { expired = true; cancel(); resolve(null); }, timeoutMs);
    });
    const type = key.endsWith('.webp') ? 'image/webp' : 'image/png';
    const read = Promise.resolve(bucket.get(key)).then(async item => {
      const size = item?.size;
      if (expired || !item?.body || !Number.isSafeInteger(size) || size <= 0 ||
          size > maxImageBytes || readingBytes + size > 3 * maxImageBytes ||
          item.httpMetadata?.contentType !== type) {
        item?.body?.cancel?.().catch(() => {});
        return null;
      }
      reader = item.body.getReader();
      readingBytes += size;
      try {
        const bytes = new Uint8Array(size);
        let offset = 0;
        while (!expired) {
          const { value, done } = await reader.read();
          if (done) break;
          if (offset + value.byteLength > size) { cancel(); return null; }
          bytes.set(value, offset);
          offset += value.byteLength;
        }
        if (expired || offset !== size) return null;
        return new Response(bytes, { headers: { 'Content-Type': type } });
      } finally {
        readingBytes -= size;
        reader.releaseLock();
      }
    });
    return await Promise.race([read, timeout]);
  } catch {
    // Failure of R2 must not prevent a read from the current source.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
