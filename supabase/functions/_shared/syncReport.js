// What went wrong, as a short code for the error notifier (v4.3): the HTTP
// status, IBKR's own four-digit code, or a word. No Deno imports: tested
// with the app's unit tests.
export function errorCode(error) {
  const message = error instanceof Error ? error.message : String(error)
  const http = message.match(/HTTP (\d{3})\b/)
  if (http) return http[1]
  // "Flex SendRequest: Fail 1012 – Token has expired."
  const flex = message.match(/^Flex \w+: \w+ (\d{4})\b/)
  if (flex) return flex[1]
  if (/not ready/.test(message)) return 'not ready'
  if (/timed out|timeout|abort/i.test(message)) return 'timeout'
  if (/no answer|error sending request|dns|connect/i.test(message)) return 'no answer'
  return 'error'
}

// The technical line that is stored. Without any web address: a broken
// connection names the full address, and that can contain an access token.
export function errorLine(error) {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/\bhttps?:[^\s)]*/gi, '(address)').slice(0, 200)
}
