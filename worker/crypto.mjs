import crypto from "node:crypto";

// Same format as the web app: base64( iv[12] | tag[16] | ciphertext ), AES-256-GCM.
function key() {
  const k = Buffer.from(process.env.ENCRYPTION_KEY || "", "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  return k;
}

export function decrypt(blob) {
  const raw = Buffer.from(blob, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
