import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvContent,
  calculateTotals,
  extractSavedClients,
  formatDateFR,
  formatMoney,
  generateNextInvoiceNumber,
  validateInvoiceForSave,
} from './invoice';
import { InvoiceRecord } from '../types/invoice';

test('calculateTotals computes subtotal, discount, tax, and net total accurately', () => {
  const totals = calculateTotals({
    items: [
      { description: 'Logiciel ERP', qty: 2, price: 100000 },
      { description: 'Formation', qty: 1, price: 50000 },
    ],
    discount: 10,
    tax: 20,
  });

  assert.equal(totals.subtotal, 250000);
  assert.equal(totals.discountAmount, 25000);
  assert.equal(totals.taxAmount, 45000);
  assert.equal(totals.total, 270000);
});

test('calculateTotals clamps invalid negative/over-100 rates', () => {
  const totals = calculateTotals({
    items: [{ description: 'Item', qty: -3, price: 1000 }],
    discount: 150,
    tax: -10,
  });

  assert.equal(totals.subtotal, 0);
  assert.equal(totals.discountRate, 100);
  assert.equal(totals.taxRate, 0);
  assert.equal(totals.total, 0);
});

test('generateNextInvoiceNumber increments sequence for matching prefix and year', () => {
  const next = generateNextInvoiceNumber(
    [{ number: 'FAC-2026-001' }, { number: 'FAC-2026-004' }, { number: 'DEV-2026-009' }],
    'fac',
    2026
  );
  assert.equal(next, 'FAC-2026-005');
});

test('formatDateFR and formatMoney format Malagasy/French invoices properly', () => {
  assert.equal(formatDateFR('2026-12-02'), '02/12/2026');
  assert.equal(formatMoney(125000, 'Ar'), '125 000 Ar');
  assert.equal(formatMoney(99.6, '€'), '100 €');
});

test('extractSavedClients deduplicates clients case-insensitively', () => {
  const sample: InvoiceRecord[] = [
    {
      id: '1',
      number: 'FAC-2026-001',
      status: 'Payée',
      date: '2026-12-01',
      dueDate: '2026-12-16',
      currency: 'Ar',
      clientName: 'Société RAVINALA',
      clientPhone: '034 11 222 33',
      clientEmail: 'ravinala@mg',
      clientAddress: 'Antananarivo',
      items: [],
      discount: 0,
      tax: 0,
      notes: '',
    },
    {
      id: '2',
      number: 'FAC-2026-002',
      status: 'En attente',
      date: '2026-12-02',
      dueDate: '',
      currency: 'Ar',
      clientName: 'société ravinala',
      clientPhone: '',
      clientEmail: '',
      clientAddress: '',
      items: [],
      discount: 0,
      tax: 0,
      notes: '',
    },
  ];

  const clients = extractSavedClients(sample);
  assert.equal(clients.length, 1);
  assert.equal(clients[0].phone, '034 11 222 33');
});

test('buildCsvContent escapes quotes and calculates totals', () => {
  const csv = buildCsvContent([
    {
      id: '1',
      number: 'FAC-2026-001',
      status: 'Payée',
      date: '2026-12-02',
      dueDate: '2026-12-17',
      currency: 'Ar',
      clientName: 'Client "Alpha"',
      clientPhone: '03400',
      clientEmail: 'a@b.c',
      clientAddress: '',
      items: [{ description: 'Service', qty: 2, price: 25000 }],
      discount: 0,
      tax: 0,
      notes: '',
    },
  ]);

  assert.ok(csv.includes('"Client ""Alpha"""'));
  assert.ok(csv.includes('50000;Ar;Payée'));
});

test('validateInvoiceForSave rejects empty invoice number', () => {
  const err = validateInvoiceForSave({
    id: null,
    number: '   ',
    status: 'Payée',
    date: '2026-12-02',
    dueDate: '',
    currency: 'Ar',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    clientAddress: '',
    items: [],
    discount: 0,
    tax: 0,
    notes: '',
  });
  assert.ok(err !== null);
});
