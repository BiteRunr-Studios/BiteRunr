export type Entry =
  | { kind: "code" }
  | { kind: "join"; code: string }
  | { kind: "bill"; token: string }
  | { kind: "return"; cancel: boolean }
  | { kind: "invalid" };

export function entry(url: URL): Entry {
  const path = url.pathname.replace(/\/+$/, "");
  const invite = path.match(/^\/join\/([a-z0-9]{8})$/i);
  if (invite) return { kind: "join", code: invite[1].toUpperCase() };
  if (path === "/bill" && (!url.hash || /^#[a-f0-9]{64}$/.test(url.hash)))
    return { kind: "bill", token: url.hash.slice(1) };
  if (path === "/return")
    return { kind: "return", cancel: url.searchParams.get("cancel") === "1" };
  return { kind: path ? "invalid" : "code" };
}

export function createToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function checkoutUrl(value: string) {
  const url = new URL(value);
  if (
    url.origin !== "https://checkout.stripe.com" ||
    url.username ||
    url.password
  )
    throw new Error("Invalid checkout destination");
  return url.href;
}
