import {
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  InvoiceRecord,
} from '../types/invoice';

const STORAGE_KEY_INVOICES = 'mco_groupe_invoices_db_v1';
const STORAGE_KEY_COMPANY = 'mco_groupe_company_settings_v1';

async function authFetch<T>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur (${response.status})`);
  }
  return data as T;
}

export function loadLocalCompanySettings(): CompanySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMPANY);
    if (raw) {
      return { ...DEFAULT_COMPANY_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_COMPANY_SETTINGS };
}

export function saveLocalCompanySettings(settings: CompanySettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_COMPANY, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors
  }
}

export function loadLocalInvoices(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INVOICES);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalInvoices(invoices: InvoiceRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_INVOICES, JSON.stringify(invoices));
  } catch {
    // Ignore storage write errors
  }
}

export async function fetchCompanySettingsApi(
  token: string
): Promise<CompanySettings | null> {
  const data = await authFetch<{ settings: CompanySettings | null }>(
    '/api/company',
    token
  );
  return data.settings;
}

export async function saveCompanySettingsApi(
  token: string,
  settings: CompanySettings
): Promise<CompanySettings> {
  const data = await authFetch<{ settings: CompanySettings }>(
    '/api/company',
    token,
    {
      method: 'PUT',
      body: JSON.stringify(settings),
    }
  );
  return data.settings;
}

export async function fetchInvoicesApi(token: string): Promise<InvoiceRecord[]> {
  const data = await authFetch<{ invoices: InvoiceRecord[] }>(
    '/api/invoices',
    token
  );
  return data.invoices;
}

export async function createInvoiceApi(
  token: string,
  invoice: InvoiceRecord
): Promise<InvoiceRecord> {
  const data = await authFetch<{ invoice: InvoiceRecord }>(
    '/api/invoices',
    token,
    {
      method: 'POST',
      body: JSON.stringify(invoice),
    }
  );
  return data.invoice;
}

export async function updateInvoiceApi(
  token: string,
  id: string,
  invoice: InvoiceRecord
): Promise<InvoiceRecord> {
  const data = await authFetch<{ invoice: InvoiceRecord }>(
    `/api/invoices/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify(invoice),
    }
  );
  return data.invoice;
}

export async function deleteInvoiceApi(token: string, id: string): Promise<void> {
  await authFetch<{ deleted: boolean }>(
    `/api/invoices/${encodeURIComponent(id)}`,
    token,
    {
      method: 'DELETE',
    }
  );
}

export async function importInvoicesApi(
  token: string,
  invoices: InvoiceRecord[]
): Promise<InvoiceRecord[]> {
  const data = await authFetch<{ invoices: InvoiceRecord[] }>(
    '/api/invoices/import',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ invoices }),
    }
  );
  return data.invoices;
}
