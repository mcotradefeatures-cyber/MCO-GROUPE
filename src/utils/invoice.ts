import {
  CompanySettings,
  CurrencyCode,
  InvoiceRecord,
  InvoiceTotals,
  SavedClient,
} from '../types/invoice';

export function getTodayISO(refDate = new Date()): string {
  return refDate.toISOString().split('T')[0];
}

export function getDueDateISO(days = 15, refDate = new Date()): string {
  const d = new Date(refDate.getTime());
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export function formatDateFR(isoStr: string): string {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode | string = 'Ar'
): string {
  const num = Number(amount) || 0;
  const formatted = Math.round(num)
    .toLocaleString('fr-FR')
    .replace(/\u202f|\u00a0/g, ' ');
  return `${formatted} ${currency}`;
}

export function calculateTotals(
  inv: Pick<InvoiceRecord, 'items' | 'discount' | 'tax'>
): InvoiceTotals {
  const subtotal = (inv.items || []).reduce((sum, item) => {
    const qty = Number(item.qty) || 0;
    const price = Number(item.price) || 0;
    return sum + Math.max(0, qty) * Math.max(0, price);
  }, 0);

  const discountRate = Math.max(0, Math.min(100, Number(inv.discount) || 0));
  const discountAmount = subtotal * (discountRate / 100);
  const afterDiscount = subtotal - discountAmount;

  const taxRate = Math.max(0, Math.min(100, Number(inv.tax) || 0));
  const taxAmount = afterDiscount * (taxRate / 100);
  const total = afterDiscount + taxAmount;

  return {
    subtotal,
    discountRate,
    discountAmount,
    taxRate,
    taxAmount,
    total,
  };
}

export function generateNextInvoiceNumber(
  invoices: Array<Pick<InvoiceRecord, 'number'>>,
  invoicePrefix = 'FAC',
  year = new Date().getFullYear()
): string {
  const prefix = (invoicePrefix || 'FAC').trim().toUpperCase();
  const base = `${prefix}-${year}-`;
  let maxSeq = 0;

  for (const inv of invoices) {
    if (inv.number && inv.number.startsWith(base)) {
      const suffix = parseInt(inv.number.slice(base.length), 10);
      if (!Number.isNaN(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }

  return `${base}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function createEmptyInvoice(
  invoices: Array<Pick<InvoiceRecord, 'number'>>,
  company: Pick<CompanySettings, 'invoicePrefix' | 'defaultCurrency' | 'defaultTax'>
): InvoiceRecord {
  return {
    id: null,
    number: generateNextInvoiceNumber(invoices, company.invoicePrefix),
    status: 'Payée',
    date: getTodayISO(),
    dueDate: getDueDateISO(15),
    currency: company.defaultCurrency || 'Ar',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    clientAddress: '',
    items: [{ description: 'Prestation de service / Produit', qty: 1, price: 50000 }],
    discount: 0,
    tax: Number(company.defaultTax) || 0,
    notes: 'Merci pour votre confiance.\nRèglement à réception de la facture.',
  };
}

export function extractSavedClients(invoices: InvoiceRecord[]): SavedClient[] {
  const clientsMap = new Map<string, SavedClient>();
  for (const inv of invoices) {
    const name = (inv.clientName || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!clientsMap.has(key)) {
      clientsMap.set(key, {
        key,
        name,
        phone: inv.clientPhone || '',
        email: inv.clientEmail || '',
        address: inv.clientAddress || '',
      });
    }
  }
  return Array.from(clientsMap.values());
}

export function buildCsvContent(invoices: InvoiceRecord[]): string {
  const headers = [
    'Numero',
    'Date',
    'Echeance',
    'Client',
    'Telephone',
    'Email',
    'Total',
    'Devise',
    'Statut',
  ];
  const rows = invoices.map((inv) => {
    const totals = calculateTotals(inv);
    return [
      inv.number,
      inv.date,
      inv.dueDate,
      `"${(inv.clientName || '').replace(/"/g, '""')}"`,
      `"${(inv.clientPhone || '').replace(/"/g, '""')}"`,
      `"${(inv.clientEmail || '').replace(/"/g, '""')}"`,
      Math.round(totals.total),
      inv.currency || 'Ar',
      inv.status,
    ].join(';');
  });

  return '\uFEFF' + [headers.join(';'), ...rows].join('\n');
}

export function validateInvoiceForSave(inv: InvoiceRecord): string | null {
  if (!(inv.number || '').trim()) {
    return 'Veuillez saisir un numéro de facture.';
  }
  if (!inv.date) {
    return "Veuillez indiquer une date d'émission.";
  }
  return null;
}
