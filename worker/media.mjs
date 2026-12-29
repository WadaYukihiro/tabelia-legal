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

// Bound the wait for R2 metadata on a cache miss. A late stream must not win
// over, or keep resources open during, a request to the existing origin.
export async function deliveryResponse(bucket, key, timeoutMs = 1500) {
  if (!key || !bucket) return null;
  let timer, expired = false;
  try {
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => { expired = true; resolve(null); }, timeoutMs);
    });
    const type = key.endsWith('.webp') ? 'image/webp' : 'image/png';
    const read = Promise.resolve(bucket.get(key)).then(item => {
      if (expired || !item?.body || !(item.size > 0) || item.httpMetadata?.contentType !== type) {
        item?.body?.cancel?.().catch(() => {});
        return null;
      }
      return new Response(item.body, { headers: { 'Content-Type': type } });
    });
    return await Promise.race([read, timeout]);
  } catch {
    // Failure of R2 must not prevent a read from the current source.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
