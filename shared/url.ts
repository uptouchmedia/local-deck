export function localUrl(value: string, port: number) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw Error(
      "Use a local HTTP or HTTPS URL with localhost, 127.0.0.1 or [::1].",
    );
  url.port = String(port);
  return url.href;
}
