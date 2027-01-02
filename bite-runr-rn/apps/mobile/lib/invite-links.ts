const INVITE_CODE_RE = /^[a-z0-9]{8}$/i;
const NATIVE_INVITE_URL_RE =
  /^biterunr:\/\/join\/([a-z0-9]{8})\/?(?:[?#].*)?$/i;
const HTTP_URL_RE =
  /^(https?):\/\/([^/?#\s]+)(\/[^?#\s]*)?(?:\?[^#\s]*)?(?:#[^\s]*)?$/i;
const IPV6_AUTHORITY_RE = /^(\[[0-9a-f:.]+\])(?::(\d+))?$/i;
const HOST_AUTHORITY_RE =
  /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::(\d+))?$/i;

type ParsedWebBase = {
  protocol: "https:" | "http:";
  host: string;
};

type ParsedHttpUrl = {
  protocol: "https:" | "http:";
  hostname: string;
  port: string;
  host: string;
  path: string;
};

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
  );
}

function parseHttpUrl(raw: string): ParsedHttpUrl | null {
  const match = raw.match(HTTP_URL_RE);
  if (!match) return null;

  const protocol = `${match[1].toLowerCase()}:` as "https:" | "http:";
  const authority = match[2];
  const path = match[3] ?? "";

  if (authority.includes("@")) return null;

  const authorityMatch = authority.startsWith("[")
    ? authority.match(IPV6_AUTHORITY_RE)
    : authority.match(HOST_AUTHORITY_RE);
  if (!authorityMatch) return null;

  const hostname = authorityMatch[1].toLowerCase();
  const rawPort = authorityMatch[2] ?? "";

  if (rawPort) {
    const portNum = Number(rawPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
  }

  const isDefaultPort =
    (protocol === "https:" && rawPort === "443") ||
    (protocol === "http:" && rawPort === "80");
  const port = isDefaultPort ? "" : rawPort;
  const host = port ? `${hostname}:${port}` : hostname;

  return { protocol, hostname, port, host, path };
}

function parseGuestWebBase(raw?: string | null): ParsedWebBase | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const hasOtherScheme =
    !hasScheme && /^[a-z][a-z0-9+.-]*:(?!\d+(?:\/|$))/i.test(trimmed);
  if (hasOtherScheme) return null;

  const parsed = parseHttpUrl(hasScheme ? trimmed : `https://${trimmed}`);
  if (!parsed) return null;

  const loopback = isLoopbackHost(parsed.hostname);
  if (!loopback && !parsed.hostname.includes(".")) return null;

  const protocol: "https:" | "http:" =
    parsed.protocol === "http:" && !loopback ? "https:" : parsed.protocol;
  const port =
    protocol === "https:" && parsed.port === "443" ? "" : parsed.port;
  const host = port ? `${parsed.hostname}:${port}` : parsed.hostname;

  // The guest site serves /join, /bill and /return at the origin root.
  const path = parsed.path.replace(/\/+$/, "").toLowerCase();
  if (path && path !== "/join") return null;
  return { protocol, host };
}

export function normalizeGuestWebUrl(raw?: string | null): string | null {
  const parsed = parseGuestWebBase(raw);
  if (!parsed) return null;
  return `${parsed.protocol}//${parsed.host}`;
}

export function getGuestWebUrl(override?: string | null): string | null {
  const raw =
    override !== undefined ? override : process.env.EXPO_PUBLIC_GUEST_WEB_URL;
  return normalizeGuestWebUrl(raw);
}

/** Build the invite link for QR codes and share sheets. */
export function buildInviteUrl(
  code: string,
  guestWebUrl?: string | null,
): string {
  const normalizedCode = code.trim().toUpperCase();
  const baseUrl = getGuestWebUrl(guestWebUrl);
  if (baseUrl) {
    return `${baseUrl}/join/${normalizedCode}`;
  }
  return `biterunr://join/${normalizedCode}`;
}

/** Accept a raw 8-char code, native app deep link, or configured guest web link. */
export function inviteCodeFrom(
  input: string,
  guestWebUrl?: string | null,
): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (INVITE_CODE_RE.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  const nativeMatch = trimmed.match(NATIVE_INVITE_URL_RE);
  if (nativeMatch) {
    return nativeMatch[1].toUpperCase();
  }

  const configured = parseGuestWebBase(
    guestWebUrl !== undefined
      ? guestWebUrl
      : process.env.EXPO_PUBLIC_GUEST_WEB_URL,
  );
  if (!configured) return null;

  const parsed = parseHttpUrl(trimmed);
  if (!parsed) return null;
  if (
    parsed.protocol !== configured.protocol ||
    parsed.host !== configured.host
  ) {
    return null;
  }

  const invite = parsed.path.match(/^\/join\/([a-z0-9]{8})\/*$/i);
  return invite?.[1].toUpperCase() ?? null;
}

export const guestWebOrigin = getGuestWebUrl();
