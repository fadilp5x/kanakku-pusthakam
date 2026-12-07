import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTelegramBotToken, normalizeTelegramChatId } from './telegramConfig';

test('normalizeTelegramChatId adds @ to channel usernames entered without @', () => {
  assert.equal(normalizeTelegramChatId('kanakbookreport'), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('  kanakbookreport  '), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('@kanakbookreport'), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('@@kanakbookreport'), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('"kanakbookreport"'), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('https://t.me/kanakbookreport'), '@kanakbookreport');
  assert.equal(normalizeTelegramChatId('t.me/kanakbookreport/'), '@kanakbookreport');
});

test('normalizeTelegramChatId preserves numeric chat IDs without adding @', () => {
  assert.equal(normalizeTelegramChatId('-1001234567890'), '-1001234567890');
  assert.equal(normalizeTelegramChatId('123456789'), '123456789');
  assert.equal(normalizeTelegramChatId(''), '');
  assert.equal(normalizeTelegramChatId(undefined), '');
});

test('normalizeTelegramBotToken trims whitespace, quotes, and accidental bot prefix', () => {
  assert.equal(normalizeTelegramBotToken('123456:ABC-DEF'), '123456:ABC-DEF');
  assert.equal(normalizeTelegramBotToken('  "123456:ABC-DEF"  '), '123456:ABC-DEF');
  assert.equal(normalizeTelegramBotToken('bot123456:ABC-DEF'), '123456:ABC-DEF');
  assert.equal(normalizeTelegramBotToken(''), '');
});
