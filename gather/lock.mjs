// The gathered stories include the outlets' own summaries and this repo is public, so they are locked for one reader.
// Each morning's run makes a new pair of keys, sends the public half in request.json and keeps the other half to itself.
import { generateKeyPairSync, createPublicKey, createPrivateKey, diffieHellman, hkdfSync, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";

const pub = x => createPublicKey({ key: { kty: "OKP", crv: "X25519", x }, format: "jwk" });
const shared = (privateKey, publicKey) => Buffer.from(hkdfSync("sha256", diffieHellman({ privateKey, publicKey }), Buffer.alloc(0), "the-bureau", 32));

export function newKeys() {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  return { key: publicKey.export({ format: "jwk" }).x, mine: privateKey.export({ format: "jwk" }) };
}
export function lock(text, key) {
  const once = generateKeyPairSync("x25519"), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", shared(once.privateKey, pub(key)), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return { from: once.publicKey.export({ format: "jwk" }).x, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}
export function unlock(box, mine) {
  const d = createDecipheriv("aes-256-gcm", shared(createPrivateKey({ key: mine, format: "jwk" }), pub(box.from)), Buffer.from(box.iv, "base64"));
  d.setAuthTag(Buffer.from(box.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(box.data, "base64")), d.final()]).toString("utf8");
}
