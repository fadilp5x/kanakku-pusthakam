/**
 * Normalizes Telegram channel/chat identifiers entered in environment secrets.
 * - Preserves numeric chat IDs (e.g. "-1001234567890" or "123456789").
 * - Automatically prepends "@" to public channel/group usernames entered without "@".
 * - Strips accidental surrounding quotes, whitespace, or "https://t.me/" URL prefixes.
 */
export function normalizeTelegramChatId(raw: string | undefined): string {
  let val = (raw ?? '').trim();
  if (!val) return '';

  // Strip accidental surrounding quotes
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }

  // Strip optional t.me / telegram.me link prefix and trailing path/query
  val = val
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, '')
    .replace(/^(t\.me|telegram\.me)\//i, '')
    .replace(/[/?#].*$/, '')
    .trim();

  if (!val) return '';

  // Numeric chat IDs (private groups/channels like -100... or user IDs) must NOT have '@'
  if (/^-?\d+$/.test(val)) {
    return val;
  }

  // Public channel/group usernames MUST start with a single '@'
  const cleanHandle = val.replace(/^@+/, '').trim();
  return cleanHandle ? `@${cleanHandle}` : '';
}

/**
 * Normalizes a Telegram Bot Token entered in environment secrets.
 * Strips accidental whitespace, surrounding quotes, or a leading "bot" prefix.
 */
export function normalizeTelegramBotToken(raw: string | undefined): string {
  let val = (raw ?? '').trim();
  if (!val) return '';

  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }

  // Handle common mistake where users paste "bot123456:ABC..." instead of "123456:ABC..."
  const botPrefixMatch = val.match(/^bot(\d+:.+)$/i);
  if (botPrefixMatch) {
    val = botPrefixMatch[1];
  }

  return val;
}
