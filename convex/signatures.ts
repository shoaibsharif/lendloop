const bytes = new TextEncoder();

async function importKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    bytes.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function sign(
  secret: string,
  action: string,
  data: string,
  time = Date.now(),
) {
  const key = await importKey(secret);
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    bytes.encode(time + "." + action + "." + data),
  );
  return {
    time,
    data,
    signature: Array.from(new Uint8Array(mac), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join(""),
  };
}

export async function verify(
  secret: string,
  action: string,
  input: unknown,
): Promise<string | null> {
  if (!input || typeof input !== "object") return null;
  const { time, data, signature } = input as Record<string, unknown>;
  if (
    typeof time !== "number" ||
    !Number.isSafeInteger(time) ||
    Math.abs(Date.now() - time) > 300_000 ||
    typeof data !== "string" ||
    data.length > 160 ||
    typeof signature !== "string" ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return null;
  const raw = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
  return (await crypto.subtle.verify(
    "HMAC",
    await importKey(secret),
    raw,
    bytes.encode(time + "." + action + "." + data),
  ))
    ? data
    : null;
}
