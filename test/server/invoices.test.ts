import { expect, test, describe, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import nock from 'nock';
import { cloneDeep } from 'lodash-es';
import appRouter from '../../server/index.js';
import { createPng, getPdfImageWidths, snapshotPDF } from '../utils.js';

const API_URL = process.env.API_URL as string;

const oscHost = {
  id: 'host-osc',
  slug: 'opensource',
  name: 'Open Source Collective',
  legalName: 'Open Source Collective 501(c)(6)',
  imageUrl: 'https://example.com/osc.png',
  website: 'https://oscollective.org',
  settings: {},
  location: { address: '440 N Barranca Ave #3939, Covina, CA 91723', country: 'US' },
};

const genericHost = {
  id: 'host-generic',
  slug: 'test-host',
  name: 'Test Host',
  legalName: 'Test Host Legal',
  imageUrl: null,
  website: 'https://example.com',
  settings: { invoice: { templates: { default: { info: 'Thank you for your contribution!' } } } },
  location: { address: '123 Host St\nSpringfield, IL 62701', country: 'US' },
};

const mockTransaction = {
  id: 'txn1',
  legacyId: 4242,
  type: 'CREDIT',
  kind: 'CONTRIBUTION',
  createdAt: '2026-03-04T10:00:00Z',
  clearedAt: '2026-03-05T00:00:00Z',
  description: 'Monthly contribution to Babel',
  invoiceTemplate: null,
  isRefund: false,
  isRefunded: false,
  permissions: { canDownloadInvoice: true },
  host: oscHost,
  amountInHostCurrency: { valueInCents: 2500, currency: 'USD' },
  fromAccount: {
    id: 'user1',
    slug: 'test-user',
    name: 'Test User',
    legalName: 'Test User Legal',
    emails: ['user@example.com'],
    location: { address: '456 User St\nBerlin', country: 'DE' },
  },
  toAccount: { id: 'coll1', name: 'Babel' },
  order: { id: 'order1', description: null, tax: null, tier: null },
};

const mockTransactionResponse = (transaction: Record<string, unknown>) => JSON.stringify({ data: { transaction } });

describe('Invoices Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use('/', appRouter);
    nock.disableNetConnect();
    nock.enableNetConnect(host => ['127.0.0.1', 'localhost', API_URL].includes(host.split(':')[0]));
  });

  afterEach(() => {
    nock.cleanAll();
    nock.enableNetConnect();
    vi.restoreAllMocks();
  });

  describe('GET /invoices/:hostSlug/transaction/:transactionUuid/:filename.pdf', () => {
    const get = () =>
      request(app).get('/invoices/opensource/transaction/txn1/invoice.pdf').set('Authorization', 'Bearer test-token');

    test('should respond with 204 to OPTIONS', async () => {
      const response = await request(app).options('/invoices/opensource/transaction/txn1/invoice.pdf');
      expect(response.status).toBe(204);
    });

    test('should generate an invoice with the custom template of the host', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse(mockTransaction));

      const response = await get();
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('application/pdf');
      expect(getPdfImageWidths(response.body)).toContain(666); // The OSC logo
      expect(response.body.toString('latin1')).toContain('Invoice OSC P4242');
    });

    test('should use the CREDIT side when requesting the DEBIT transaction', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(
          200,
          mockTransactionResponse({
            ...mockTransaction,
            id: 'debit1',
            legacyId: 4241,
            type: 'DEBIT',
            host: null,
            oppositeTransaction: mockTransaction,
          }),
        );

      const response = await get();
      expect(response.status).toBe(200);
      expect(response.body.toString('latin1')).toContain('Invoice OSC P4242');
    });

    test('should generate a generic invoice from the host information', async () => {
      const transaction = {
        ...mockTransaction,
        host: genericHost,
        fromAccount: {
          ...mockTransaction.fromAccount,
          legalName: 'شركة الأفق للبرمجيات',
          location: { address: 'شارع الملك فهد، حي العليا 12\nRiyadh 12345, Saudi Arabia', country: 'SA' },
        },
      };
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse(transaction));

      const response = await request(app)
        .get('/invoices/test-host/transaction/txn1/invoice.pdf')
        .set('Authorization', 'Bearer test-token');
      expect(response.status).toBe(200);
      await snapshotPDF(response.body, 'host_invoice_generic_template.pdf');
    });

    test('should use the embedded image of the host invoice template as logo', async () => {
      const embeddedPng = createPng(321, 123);
      nock('https://example.com').get('/logo.png').reply(200, embeddedPng, { 'Content-Type': 'image/png' });
      const host = cloneDeep(genericHost);
      (host.settings.invoice.templates.default as Record<string, string>).embeddedImage =
        'https://example.com/logo.png';
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse({ ...mockTransaction, host }));

      const response = await request(app)
        .get('/invoices/test-host/transaction/txn1/invoice.pdf')
        .set('Authorization', 'Bearer test-token');
      expect(response.status).toBe(200);
      expect(getPdfImageWidths(response.body)).toEqual([321]);
    });

    test('should return 404 if the transaction is not from this host', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse({ ...mockTransaction, host: genericHost }));

      expect((await get()).status).toBe(404);
    });

    test('should return 400 for other kinds of transactions', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse({ ...mockTransaction, kind: 'HOST_FEE' }));

      expect((await get()).status).toBe(400);
    });

    test('should return 400 for refunded contributions', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse({ ...mockTransaction, isRefunded: true }));

      expect((await get()).status).toBe(400);
    });

    test('should return 404 for non-existent transaction', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse(null as unknown as Record<string, unknown>));

      expect((await get()).status).toBe(404);
    });

    test('should return 403 when the user cannot download the invoice', async () => {
      nock(API_URL)
        .post(/\/graphql\/v2/)
        .reply(200, mockTransactionResponse({ ...mockTransaction, permissions: { canDownloadInvoice: false } }));

      expect((await get()).status).toBe(403);
    });

    test('should require authentication', async () => {
      const response = await request(app).get('/invoices/opensource/transaction/txn1/invoice.pdf');
      expect(response.status).toBe(401);
    });
  });
});
