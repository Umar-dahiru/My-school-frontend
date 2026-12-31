import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const output = 'artifacts/subscription-billing';
await mkdir(output, { recursive: true });
const vite = await createServer({ server: { host: '127.0.0.1', port: 4173, strictPort: true } });
await vite.listen();
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const errors = [];
let lifecycleState = 'trial';

const tiers = [
  { id: 'tier-1-id', code: 'tier_1', name: 'Tier 1', pricePerStudentKobo: 20000, minimumInvoiceKobo: 3000000, availabilityStatus: 'live' },
  { id: 'tier-2-id', code: 'tier_2', name: 'Tier 2', pricePerStudentKobo: 40000, minimumInvoiceKobo: 5000000, availabilityStatus: 'live' },
  { id: 'tier-3-id', code: 'tier_3', name: 'Tier 3', pricePerStudentKobo: 60000, minimumInvoiceKobo: 7500000, availabilityStatus: 'live' },
];

function lifecycle() {
  const states = {
    active: { state: 'active', tierCode: 'tier_2', tierLevel: 2, daysLeft: 30, readOnlyAt: '2027-01-29T23:00:00.000Z', writeAllowed: true },
    trial: { state: 'trial', tierCode: 'tier_2', tierLevel: 2, daysLeft: 8, readOnlyAt: '2027-01-29T23:00:00.000Z', writeAllowed: true },
    due_soon: { state: 'due_soon', tierCode: 'tier_2', tierLevel: 2, daysLeft: 5, readOnlyAt: '2027-01-29T23:00:00.000Z', writeAllowed: true },
    grace: { state: 'grace', tierCode: 'tier_2', tierLevel: 2, daysLeft: 14, readOnlyAt: '2027-01-29T23:00:00.000Z', writeAllowed: true },
    read_only: { state: 'read_only', tierCode: 'tier_2', tierLevel: 2, daysLeft: 0, readOnlyAt: '2027-01-29T23:00:00.000Z', writeAllowed: false },
  };
  return states[lifecycleState];
}

const invoice = {
  id: '88888888-8888-4888-8888-888888888888',
  invoiceNumber: 'NXT-INV-2027-000001',
  paymentReference: 'NXTSCH-NXT-INV-2027-000001',
  status: 'paid',
  paymentStatus: 'approved',
  academicYear: '2026/2027',
  term: 'First Term',
  termStartDate: '2026-09-14',
  periodEndDate: '2026-12-18',
  dueDate: '2026-09-14',
  studentCount: 125,
  pricePerStudentKobo: 40000,
  minimumInvoiceKobo: 5000000,
  totalKobo: 5000000,
  issuedAt: '2026-09-01T10:00:00.000Z',
  tierCode: 'tier_2',
  tierName: 'Tier 2',
  receiptNumber: 'NXT-RCP-2027-000001',
  receiptIssuedAt: '2026-09-04T11:00:00.000Z',
  confirmedAt: '2026-09-04T11:00:00.000Z',
};

const schoolUser = { id: '11111111-1111-4111-8111-111111111111', role: 'admin', schoolId: '11111111-1111-4111-8111-111111111111', schoolName: 'Sample Academy', schoolCode: 'NXTSCH' };
const platformUser = { id: '22222222-2222-4222-8222-222222222222', role: 'platform_admin', isPlatformAdmin: true };

try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.includes('/api/')) return route.continue();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,authorization',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = url.pathname.slice(url.pathname.indexOf('/api/') + 4);
    let body = {};
    if (path === '/subscription/access') body = lifecycle();
    else if (path === '/billing/subscription') body = {
      subscription: { tierCode: 'tier_2', tierName: 'Tier 2', status: 'active', trialEndsAt: '2026-09-14T10:00:00.000Z', endsAt: '2026-12-19T00:00:00.000Z', pendingTierId: null, lifecycle: lifecycle() },
      lifecycle: lifecycle(),
    };
    else if (path === '/billing/notifications') body = { data: [] };
    else if (path === '/billing/tiers' || path === '/platform/tiers') body = { data: tiers };
    else if (path === '/billing/history') body = { data: [] };
    else if (path === '/billing/invoices') body = { data: [invoice] };
    else if (path === '/billing/payment-instructions') body = { bankName: 'Sample Bank', accountName: 'Nextech SMS', accountNumber: '0000000000', whatsappNumber: '2349030000000', schoolCode: 'NXTSCH' };
    else if (path === '/platform/billing') body = {
      schools: [{
        schoolId: schoolUser.schoolId, schoolName: 'Sample Academy', schoolCode: 'NXTSCH',
        subscriptionId: '33333333-3333-4333-8333-333333333333', storedStatus: 'active',
        trialEndsAt: '2026-09-14T10:00:00.000Z', endsAt: '2027-01-15T23:00:00.000Z',
        amountDueKobo: 5000000, pendingTierId: null, tierCode: 'tier_2', tierName: 'Tier 2',
        pendingTierCode: null, pendingTierName: null, trialExtendedAt: null, adminSuspendedAt: null,
        lifecycle: lifecycle(),
      }],
      waitingPayments: [{
        paymentId: '44444444-4444-4444-8444-444444444444', schoolId: schoolUser.schoolId,
        schoolName: 'Sample Academy', schoolCode: 'NXTSCH', amountKobo: 5000000,
        paymentReference: invoice.paymentReference, submittedAt: '2026-12-30T10:00:00.000Z',
        invoiceNumber: invoice.invoiceNumber, academicYear: '2026/2027', term: 'First Term',
        periodEndDate: '2027-01-15', tierName: 'Tier 2', studentCount: 125,
      }],
    };
    else body = {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });

  await page.addInitScript(({ schoolUser, platformUser }) => {
    localStorage.setItem('smartschool_token', 'screenshot-school-token');
    localStorage.setItem('smartschool_user', JSON.stringify(schoolUser));
    localStorage.setItem('nextech_platform_token', 'screenshot-platform-token');
    localStorage.setItem('nextech_platform_user', JSON.stringify(platformUser));
  }, { schoolUser, platformUser });

  const states = ['trial', 'due_soon', 'grace', 'read_only'];
  const bannerNames = {
    trial: 'Your 14-day trial is active',
    due_soon: 'Your subscription is due soon',
    grace: 'Your 14-day grace period is active',
    read_only: 'Your school is in read-only mode',
  };
  for (const state of states) {
    lifecycleState = state;
    await page.goto('http://127.0.0.1:4173/subscriptions', { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Billing and subscription' }).waitFor();
    const banner = page.locator('section[aria-live="polite"]').filter({ hasText: bannerNames[state] }).first();
    await banner.waitFor({ state: 'visible' });
    await banner.screenshot({ path: output + '/banner-' + state + '-360.png' });
  }

  lifecycleState = 'active';
  await page.goto('http://127.0.0.1:4173/subscriptions', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Billing and subscription' }).waitFor();
  await page.getByText('Payment history and receipts').waitFor();
  await page.screenshot({ path: output + '/billing-page-360.png', fullPage: true });

  await page.goto('http://127.0.0.1:4173/platform/billing', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Subscription billing' }).waitFor();
  await page.getByText('Waiting for confirmation', { exact: false }).first().waitFor();
  await page.screenshot({ path: output + '/platform-billing-360.png', fullPage: true });

  if (errors.length) throw new Error('Browser errors during billing screenshots:\n' + errors.join('\n'));
} finally {
  await browser.close();
  await vite.close();
}
