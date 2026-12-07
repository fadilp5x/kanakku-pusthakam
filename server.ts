import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import ExcelJS from 'exceljs';
import type {
  AttendanceRecord,
  ExpenseRecord,
  LedgerState,
  PaymentRecord,
  Worker,
} from './src/types/ledger';
import {
  buildDailySiteLog,
  calculateSiteTotals,
  calculateWorkerSummary,
  formatINR,
  getLocalDateString,
  toWholeRupees,
} from './src/utils/accounting';
import {
  normalizeTelegramBotToken,
  normalizeTelegramChatId,
} from './src/utils/telegramConfig';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const ADMIN_SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

// In-memory one-time fallback hash when ADMIN_PIN env secret is not yet configured in preview
let claimedPinSalt: string | null = null;
let claimedPinHash: Buffer | null = null;

// Simple per-IP rate limiter for Admin PIN attempts
const pinAttempts = new Map<string, { count: number; resetAt: number }>();

function checkPinRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = pinAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    pinAttempts.set(ip, { count: 0, resetAt: now + 5 * 60 * 1000 });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= 10) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedPinAttempt(ip: string) {
  const now = Date.now();
  const entry = pinAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    pinAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearPinAttempts(ip: string) {
  pinAttempts.delete(ip);
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function issueAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAt })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function isEnvAdminPinSet(): boolean {
  return typeof process.env.ADMIN_PIN === 'string' && process.env.ADMIN_PIN.trim().length >= 4;
}

function isTelegramConfigured(): boolean {
  const token = normalizeTelegramBotToken(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = normalizeTelegramChatId(process.env.TELEGRAM_CHAT_ID);
  return token.length > 10 && chatId.length > 0;
}

function sanitizeIncomingLedger(raw: unknown): LedgerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.workers) || !Array.isArray(obj.attendance) || !Array.isArray(obj.payments)) {
    return null;
  }

  const workers: Worker[] = obj.workers.slice(0, 500).map((w) => {
    const item = (w ?? {}) as Record<string, unknown>;
    return {
      id: String(item.id ?? '').slice(0, 128),
      name: String(item.name ?? '').slice(0, 80),
      role: String(item.role ?? '').slice(0, 50),
      dailyWage: toWholeRupees(Number(item.dailyWage)),
      isActive: Boolean(item.isActive),
      createdAt: String(item.createdAt ?? '').slice(0, 10),
    };
  });

  const attendance: AttendanceRecord[] = obj.attendance.slice(0, 15000).map((a) => {
    const item = (a ?? {}) as Record<string, unknown>;
    const rawStatus = String(item.status ?? 'ABSENT');
    const status = rawStatus === 'FULL' || rawStatus === 'HALF' ? rawStatus : 'ABSENT';
    return {
      id: String(item.id ?? '').slice(0, 128),
      workerId: String(item.workerId ?? '').slice(0, 128),
      date: String(item.date ?? '').slice(0, 10),
      status,
      wageSnapshot: toWholeRupees(Number(item.wageSnapshot)),
      extraAmount: toWholeRupees(Number(item.extraAmount)),
      earnedAmount: toWholeRupees(Number(item.earnedAmount)),
    };
  });

  const payments: PaymentRecord[] = obj.payments.slice(0, 15000).map((p) => {
    const item = (p ?? {}) as Record<string, unknown>;
    return {
      id: String(item.id ?? '').slice(0, 128),
      workerId: String(item.workerId ?? '').slice(0, 128),
      date: String(item.date ?? '').slice(0, 10),
      amount: toWholeRupees(Number(item.amount)),
      method: item.method === 'UPI' ? 'UPI' : 'CASH',
      note: typeof item.note === 'string' ? item.note.slice(0, 140) : undefined,
      createdAt: Number(item.createdAt) || Date.now(),
    };
  });

  const rawExpenses = Array.isArray(obj.expenses) ? obj.expenses : [];
  const expenses: ExpenseRecord[] = rawExpenses.slice(0, 15000).map((e) => {
    const item = (e ?? {}) as Record<string, unknown>;
    const cat = String(item.category ?? 'OTHER');
    const validCat =
      cat === 'MATERIAL' || cat === 'TRANSPORT' || cat === 'TEA_FOOD' || cat === 'TOOLS'
        ? cat
        : 'OTHER';
    return {
      id: String(item.id ?? '').slice(0, 128),
      date: String(item.date ?? '').slice(0, 10),
      title: String(item.title ?? '').slice(0, 80),
      category: validCat,
      amount: toWholeRupees(Number(item.amount)),
      method: item.method === 'UPI' ? 'UPI' : 'CASH',
      note: typeof item.note === 'string' ? item.note.slice(0, 140) : undefined,
      createdAt: Number(item.createdAt) || Date.now(),
    };
  });

  return { workers, attendance, payments, expenses };
}

async function buildExcelBackupBuffer(
  ledger: LedgerState,
  siteName: string,
  ownerLabel: string,
  todayDate: string
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kanakpustakam';
  wb.created = new Date();

  const currentMonth = todayDate.slice(0, 7);
  const totals = calculateSiteTotals(
    ledger.workers,
    ledger.attendance,
    ledger.payments,
    currentMonth,
    todayDate,
    ledger.expenses
  );
  const dailyLog = buildDailySiteLog(
    ledger.attendance,
    ledger.payments,
    ledger.expenses,
    todayDate
  );

  // Sheet 1: Daily Summary & Site Log
  const summarySheet = wb.addWorksheet('Daily Summary');
  summarySheet.columns = [
    { header: 'Date', key: 'date', width: 15 },
    { header: 'Day', key: 'day', width: 18 },
    { header: 'Workers Present', key: 'worked', width: 16 },
    { header: 'Full', key: 'full', width: 10 },
    { header: 'Half', key: 'half', width: 10 },
    { header: 'Absent', key: 'absent', width: 10 },
    { header: 'Wages Earned (INR)', key: 'wages', width: 20 },
    { header: 'Worker Payments (INR)', key: 'paid', width: 22 },
    { header: 'Site Expenses (INR)', key: 'expenses', width: 20 },
    { header: 'Total Cash Out (INR)', key: 'cashOut', width: 20 },
  ];

  summarySheet.insertRow(1, [`Kanakpustakam Backup — ${siteName} (${ownerLabel})`]);
  summarySheet.insertRow(2, [
    `Generated: ${new Date().toLocaleString('en-IN')}`,
    `Active Workers: ${totals.activeWorkerCount}`,
    `Pending Due: ${formatINR(totals.totalPendingWages)}`,
    `Advances: ${formatINR(totals.totalAdvancesOut)}`,
    `Month Paid: ${formatINR(totals.paidThisMonth)}`,
    `Month Expenses: ${formatINR(totals.expensesThisMonth)}`,
  ]);
  summarySheet.insertRow(3, []);
  summarySheet.getRow(1).font = { bold: true, size: 13, color: { argb: 'FF1D4ED8' } };
  summarySheet.getRow(2).font = { bold: true, size: 10 };
  summarySheet.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(4).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1D4ED8' },
  };

  for (const entry of dailyLog) {
    summarySheet.addRow({
      date: entry.date,
      day: entry.heading,
      worked: entry.workersWorkedCount,
      full: entry.fullDayCount,
      half: entry.halfDayCount,
      absent: entry.absentCount,
      wages: entry.wagesEarnedTotal,
      paid: entry.workerPaymentsTotal,
      expenses: entry.expensesTotal,
      cashOut: entry.totalCashOut,
    });
  }

  // Sheet 2: Workers & Balances
  const workersSheet = wb.addWorksheet('Workers & Balances');
  workersSheet.columns = [
    { header: 'Worker Name', key: 'name', width: 22 },
    { header: 'Role', key: 'role', width: 16 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Daily Wage (INR)', key: 'wage', width: 18 },
    { header: 'Days Worked', key: 'days', width: 14 },
    { header: 'Total Earned (INR)', key: 'earned', width: 18 },
    { header: 'Total Paid (INR)', key: 'paid', width: 18 },
    { header: 'Pending Due (INR)', key: 'due', width: 18 },
    { header: 'Advance (INR)', key: 'advance', width: 16 },
  ];
  workersSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  workersSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF059669' },
  };

  for (const worker of ledger.workers) {
    const s = calculateWorkerSummary(worker.id, ledger.attendance, ledger.payments);
    workersSheet.addRow({
      name: worker.name,
      role: worker.role,
      status: worker.isActive ? 'Active' : 'Inactive',
      wage: worker.dailyWage,
      days: s.totalDaysWorked,
      earned: s.totalEarned,
      paid: s.totalPaid,
      due: s.balance > 0 ? s.balance : 0,
      advance: s.balance < 0 ? Math.abs(s.balance) : 0,
    });
  }

  // Sheet 3: Monthly Attendance Matrix
  const [yStr, mStr] = currentMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const daysInMonth = new Date(year, month, 0).getDate();

  const matrixSheet = wb.addWorksheet(`Sheet ${currentMonth}`);
  const matrixCols: Array<{ header: string; key: string; width: number }> = [
    { header: 'Worker', key: 'name', width: 20 },
    { header: 'Wage', key: 'wage', width: 10 },
  ];
  for (let d = 1; d <= daysInMonth; d += 1) {
    matrixCols.push({ header: String(d), key: `d${d}`, width: 5 });
  }
  matrixCols.push(
    { header: 'Month Earned', key: 'mEarned', width: 14 },
    { header: 'Month Paid', key: 'mPaid', width: 14 }
  );
  matrixSheet.columns = matrixCols;
  matrixSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  matrixSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2563EB' },
  };

  const attMap = new Map<string, AttendanceRecord>();
  for (const a of ledger.attendance) {
    attMap.set(`${a.workerId}_${a.date}`, a);
  }

  for (const worker of ledger.workers) {
    const row: Record<string, string | number> = {
      name: worker.name,
      wage: worker.dailyWage,
    };
    let monthEarned = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${currentMonth}-${String(d).padStart(2, '0')}`;
      const rec = attMap.get(`${worker.id}_${dateStr}`);
      if (!rec) {
        row[`d${d}`] = '-';
      } else {
        monthEarned += rec.earnedAmount;
        const base = rec.status === 'FULL' ? 'P' : rec.status === 'HALF' ? 'H' : 'A';
        row[`d${d}`] = rec.extraAmount > 0 ? `${base}+OT` : base;
      }
    }
    const monthPaid = ledger.payments
      .filter((p) => p.workerId === worker.id && p.date.startsWith(currentMonth))
      .reduce((acc, p) => acc + p.amount, 0);
    row.mEarned = monthEarned;
    row.mPaid = monthPaid;
    matrixSheet.addRow(row);
  }

  // Sheet 4: Payments & Site Expenses
  const txSheet = wb.addWorksheet('Payments & Expenses');
  txSheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Type', key: 'type', width: 16 },
    { header: 'Worker / Expense', key: 'label', width: 24 },
    { header: 'Category / Mode', key: 'meta', width: 18 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
    { header: 'Note', key: 'note', width: 28 },
  ];
  txSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  txSheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };

  const workerById = new Map(ledger.workers.map((w) => [w.id, w.name]));
  const combinedTx: Array<{
    date: string;
    createdAt: number;
    type: string;
    label: string;
    meta: string;
    amount: number;
    note: string;
  }> = [
    ...ledger.payments.map((p) => ({
      date: p.date,
      createdAt: p.createdAt,
      type: 'Worker Payment',
      label: workerById.get(p.workerId) || p.workerId,
      meta: p.method,
      amount: p.amount,
      note: p.note || '',
    })),
    ...ledger.expenses.map((e) => ({
      date: e.date,
      createdAt: e.createdAt,
      type: 'Site Expense',
      label: e.title,
      meta: `${e.category} · ${e.method}`,
      amount: e.amount,
      note: e.note || '',
    })),
  ];

  combinedTx.sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
  for (const tx of combinedTx) {
    txSheet.addRow(tx);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/config/status', (_req: Request, res: Response) => {
    const normalizedChatId = normalizeTelegramChatId(process.env.TELEGRAM_CHAT_ID);
    res.json({
      telegramConfigured: isTelegramConfigured(),
      telegramChannel: normalizedChatId.startsWith('@') ? normalizedChatId : null,
      adminPinConfigured: isEnvAdminPinSet(),
      adminPinClaimed: Boolean(claimedPinHash),
    });
  });

  // Admin PIN verification (strictly server-side)
  app.post('/api/admin/verify-pin', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    const limit = checkPinRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many PIN attempts. Try again in ${limit.retryAfterSec}s.`,
      });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^[0-9]{4,8}$/.test(pin)) {
      res.status(400).json({ ok: false, error: 'PIN must be 4 to 8 digits.' });
      return;
    }

    let valid = false;
    if (isEnvAdminPinSet()) {
      const envPin = process.env.ADMIN_PIN!.trim();
      valid = crypto.timingSafeEqual(sha256Buffer(pin), sha256Buffer(envPin));
    } else if (claimedPinSalt && claimedPinHash) {
      const candidate = crypto.scryptSync(pin, claimedPinSalt, 32);
      valid =
        candidate.length === claimedPinHash.length &&
        crypto.timingSafeEqual(candidate, claimedPinHash);
    } else {
      res.status(409).json({
        ok: false,
        needsSetup: true,
        error: 'Admin PIN is not configured yet. Claim a temporary PIN or set ADMIN_PIN in Secrets.',
      });
      return;
    }

    if (!valid) {
      recordFailedPinAttempt(ip);
      res.status(401).json({ ok: false, error: 'Incorrect Admin PIN.' });
      return;
    }

    clearPinAttempts(ip);
    const session = issueAdminToken();
    res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
  });

  // One-time bootstrap claim when ADMIN_PIN env secret is not yet set in preview
  app.post('/api/admin/claim-pin', (req: Request, res: Response) => {
    if (isEnvAdminPinSet()) {
      res.status(403).json({
        ok: false,
        error: 'ADMIN_PIN is managed via environment Secrets.',
      });
      return;
    }
    if (claimedPinHash) {
      res.status(409).json({
        ok: false,
        error: 'Temporary Admin PIN already claimed. Enter your PIN to unlock.',
      });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^[0-9]{4,8}$/.test(pin)) {
      res.status(400).json({ ok: false, error: 'Choose a 4 to 8 digit Admin PIN.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    claimedPinSalt = salt;
    claimedPinHash = crypto.scryptSync(pin, salt, 32);

    const session = issueAdminToken();
    res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
  });

  app.get('/api/admin/session', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !verifyAdminToken(token)) {
      res.status(401).json({ ok: false });
      return;
    }
    res.json({ ok: true });
  });

  // Immediate Telegram Excel (.xlsx) backup upload
  app.post('/api/telegram/backup', async (req: Request, res: Response) => {
    if (!isTelegramConfigured()) {
      res.json({
        ok: false,
        configured: false,
        message: 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Settings -> Secrets to enable Telegram backups.',
      });
      return;
    }

    const ledger = sanitizeIncomingLedger(req.body?.ledger);
    if (!ledger) {
      res.status(400).json({ ok: false, configured: true, error: 'Invalid ledger payload.' });
      return;
    }

    const siteName =
      typeof req.body?.siteName === 'string' && req.body.siteName.trim()
        ? req.body.siteName.trim().slice(0, 80)
        : 'Kanakpustakam';
    const triggerAction =
      typeof req.body?.triggerAction === 'string' && req.body.triggerAction.trim()
        ? req.body.triggerAction.trim().slice(0, 80)
        : 'Ledger Updated';
    const ownerLabel =
      typeof req.body?.ownerEmail === 'string' && req.body.ownerEmail.trim()
        ? req.body.ownerEmail.trim().slice(0, 120)
        : 'Local Device';
    const todayDate =
      typeof req.body?.todayDate === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(req.body.todayDate)
        ? req.body.todayDate
        : getLocalDateString();

    try {
      const buffer = await buildExcelBackupBuffer(ledger, siteName, ownerLabel, todayDate);
      const safeFileSite = siteName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32) || 'Kanakpustakam';
      const timeStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `${safeFileSite}_${todayDate}_${timeStamp}.xlsx`;

      const totals = calculateSiteTotals(
        ledger.workers,
        ledger.attendance,
        ledger.payments,
        todayDate.slice(0, 7),
        todayDate,
        ledger.expenses
      );

      const caption = [
        `📊 Kanakpustakam Backup — ${siteName}`,
        `⚡ Action: ${triggerAction}`,
        `📅 Date: ${todayDate} | 👥 Present: ${totals.presentTodayCount}/${totals.activeWorkerCount}`,
        `🔴 Pending Due: ${formatINR(totals.totalPendingWages)} | 🟢 Month Paid: ${formatINR(totals.paidThisMonth)}`,
        `🧾 Month Expenses: ${formatINR(totals.expensesThisMonth)}`,
      ].join('\n');

      const botToken = normalizeTelegramBotToken(process.env.TELEGRAM_BOT_TOKEN);
      const chatId = normalizeTelegramChatId(process.env.TELEGRAM_CHAT_ID);

      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', caption);
      form.append(
        'document',
        new Blob([new Uint8Array(buffer)], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        filename
      );

      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
        method: 'POST',
        body: form,
      });

      const tgJson = (await tgRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
      };

      if (!tgRes.ok || !tgJson.ok) {
        res.status(502).json({
          ok: false,
          configured: true,
          error: tgJson.description || 'Telegram Bot API rejected the upload. Verify bot admin permission & chat ID.',
        });
        return;
      }

      res.json({
        ok: true,
        configured: true,
        filename,
        sentAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Telegram Excel backup failed:', error);
      res.status(500).json({
        ok: false,
        configured: true,
        error: 'Failed to generate or upload Excel backup.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kanakpustakam server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
