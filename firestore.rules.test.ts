import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static & invariant verification test suite for firestore.rules against the Dirty Dozen payloads.
 * Runs cleanly in Node without requiring a live Firebase Emulator JVM.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activeRulesFile = fs.existsSync(rulesPath) ? rulesPath : draftPath;
const rulesSource = fs.readFileSync(activeRulesFile, 'utf8');

test('1. Global default-deny safety net is declared first', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('2. Email verification & strict owner isolation are enforced', () => {
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /request\.auth\.uid == siteOwnerUid/);
});

test('3. Path variable hardening isValidId enforces length and regex', () => {
  assert.match(rulesSource, /function isValidId\(id\)/);
  assert.match(rulesSource, /id\.size\(\) <= 128/);
  assert.match(rulesSource, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
});

test('4. Master Gate & Global Consistency verify parent site and worker existence', () => {
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/sites\/\$\(siteOwnerUid\)\)/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/sites\/\$\(siteOwnerUid\)\/workers\/\$\(incoming\(\)\.workerId\)\)/);
});

test('5. Validation blueprints exist for Site, Worker, AttendanceRecord, and PaymentRecord', () => {
  assert.match(rulesSource, /function isValidSite\(data, siteOwnerUid\)/);
  assert.match(rulesSource, /function isValidWorker\(data, siteOwnerUid, workerId\)/);
  assert.match(rulesSource, /function isValidAttendance\(data, siteOwnerUid, recordId\)/);
  assert.match(rulesSource, /function isValidPayment\(data, siteOwnerUid, paymentId\)/);
});

test('6. Duplicate-prevention attendance ID invariant is enforced in rules', () => {
  assert.match(rulesSource, /recordId == data\.workerId \+ '_' \+ data\.date/);
});

test('7. Action-based update patterns enforce affectedKeys().hasOnly() and wrap with isValid*', () => {
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['siteName', 'pinEnabled', 'pinCode', 'updatedAt'\]\)/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['name', 'role', 'dailyWage', 'serverUpdatedAt'\]\)/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['isActive', 'serverUpdatedAt'\]\)/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['status', 'extraAmount', 'earnedAmount', 'serverUpdatedAt'\]\)/);
});

test('8. Temporal integrity requires request.time on creation and updates', () => {
  assert.match(rulesSource, /incoming\(\)\.serverCreatedAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.serverUpdatedAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.serverCreatedAt == existing\(\)\.serverCreatedAt/);
});

test('9. List queries enforce owner isolation with verified Admin RBAC override', () => {
  assert.match(rulesSource, /allow list:\s*if \(isVerifiedOwner\(siteOwnerUid\) && existing\(\)\.ownerId == request\.auth\.uid\) \|\| isAdmin\(\);/);
});

test('10. Payment and Expense amounts strictly enforce positive whole integers', () => {
  assert.match(rulesSource, /data\.amount is int && data\.amount > 0 && data\.amount <= 10000000/);
});

test('11. ExpenseRecord validation blueprint and subcollection enforce owner isolation and parent gate', () => {
  assert.match(rulesSource, /function isValidExpense\(data, siteOwnerUid, expenseId\)/);
  assert.match(rulesSource, /match \/expenses\/\{expenseId\}/);
  assert.match(rulesSource, /data\.category in \['MATERIAL', 'TRANSPORT', 'TEA_FOOD', 'TOOLS', 'OTHER'\]/);
});

test('12. Admin RBAC enforces verified email and blocks client self-assignment in /admins', () => {
  assert.match(rulesSource, /function isAdmin\(\)/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /match \/admins\/\{adminUid\}[\s\S]*?allow create, update, delete: if false;/);
  assert.match(rulesSource, /allow list: if isAdmin\(\);/);
});
