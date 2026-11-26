const SAMPLE_BYTES = 64 * 1024;

function decodeTitle(bytes: Uint8Array): string | null {
  const utf8 = new TextDecoder().decode(bytes);
  const text = utf8.includes("\uFFFD")
    ? new TextDecoder("windows-1252").decode(bytes)
    : utf8;
  const match = /(?:^|;)\s*StreamTitle='([\s\S]*?)';(?=\s*(?:[A-Za-z]+='|$))/i.exec(text.replace(/\0+$/, ""));
  return match?.[1].trim() || null;
}

export async function readIcyTitle(response: Response): Promise<string | null> {
  const interval = Number(response.headers.get("icy-metaint"));
  if (!response.ok || !response.body || !Number.isInteger(interval) || interval < 1 || interval >= SAMPLE_BYTES) {
    throw new Error("Invalid ICY response");
  }

  const reader = response.body.getReader();
  let remaining = SAMPLE_BYTES;
  let audioRemaining = interval;
  let metadata: Uint8Array | null = null;
  let metadataOffset = 0;

  try {
    while (remaining > 0) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Incomplete ICY sample");

      const length = Math.min(value.length, remaining);
      remaining -= length;
      let offset = 0;

      while (offset < length) {
        if (audioRemaining > 0) {
          const skip = Math.min(audioRemaining, length - offset);
          audioRemaining -= skip;
          offset += skip;
        } else if (!metadata) {
          const size = value[offset++] * 16;
          // A zero-length block means the stream did not send a new title.
          if (size === 0) audioRemaining = interval;
          else metadata = new Uint8Array(size);
        } else {
          const count = Math.min(metadata.length - metadataOffset, length - offset);
          metadata.set(value.subarray(offset, offset + count), metadataOffset);
          metadataOffset += count;
          offset += count;
          if (metadataOffset === metadata.length) return decodeTitle(metadata);
        }
      }
    }

    return null;
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}
