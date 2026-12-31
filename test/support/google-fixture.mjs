const originalFetch = globalThis.fetch;

// This module is loaded only for the isolated integration child. No Google credentials
// are used, and other than the loopback test database no external requests are made.
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === '127.0.0.1') return originalFetch(input, init);
  throw new Error(`Unexpected network dependency in test: ${url.origin}`);
};
