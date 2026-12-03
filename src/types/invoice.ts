export type InvoiceStatus = 'Payée' | 'En attente' | 'Brouillon';
export type CurrencyCode = 'Ar' | '€' | '$' | 'FCFA';

export interface InvoiceItem {
  description: string;
  qty: number;
  price: number;
}

export interface InvoiceRecord {
  id: string | null;
  number: string;
  status: InvoiceStatus;
  date: string;
  dueDate: string;
  currency: CurrencyCode;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientAddress: string;
  items: InvoiceItem[];
  discount: number;
  tax: number;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CompanySettings {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  nif: string;
  stat: string;
  rcs: string;
  bankDetails: string;
  footerNote: string;
  invoicePrefix: string;
  defaultCurrency: CurrencyCode;
  defaultTax: number;
  customLogoDataUrl: string;
}

export interface SavedClient {
  key: string;
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface InvoiceTotals {
  subtotal: number;
  discountRate: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  name: 'MCO GROUPE',
  tagline: 'PRODUITS LOCAUX • LOGICIELS • MARKETING',
  phone: '+261 34 00 000 00',
  email: 'contact@mcogroupe.mg',
  website: 'www.mcogroupe.mg',
  address: 'Antananarivo, Madagascar',
  nif: '',
  stat: '',
  rcs: '',
  bankDetails: '',
  footerNote: 'MCO GROUPE — Produits locaux • Logiciels • Marketing',
  invoicePrefix: 'FAC',
  defaultCurrency: 'Ar',
  defaultTax: 0,
  customLogoDataUrl: '',
};
