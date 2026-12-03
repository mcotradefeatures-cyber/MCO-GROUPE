import {
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  InvoiceRecord,
} from '../types/invoice';

const STORAGE_KEY_INVOICES = 'mco_groupe_invoices_db_v1';
const STORAGE_KEY_COMPANY = 'mco_groupe_company_settings_v1';

async function apiFetch<T>(
  url: string,
  token?: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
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
  token?: string | null
): Promise<CompanySettings | null> {
  const data = await apiFetch<{ settings: CompanySettings | null }>(
    '/api/company',
    token
  );
  return data.settings;
}

export async function saveCompanySettingsApi(
  settings: CompanySettings,
  token?: string | null
): Promise<CompanySettings> {
  const data = await apiFetch<{ settings: CompanySettings }>(
    '/api/company',
    token,
    {
      method: 'PUT',
      body: JSON.stringify(settings),
    }
  );
  return data.settings;
}

export async function fetchInvoicesApi(
  token?: string | null
): Promise<InvoiceRecord[]> {
  const data = await apiFetch<{ invoices: InvoiceRecord[] }>(
    '/api/invoices',
    token
  );
  return data.invoices;
}

export async function createInvoiceApi(
  invoice: InvoiceRecord,
  token?: string | null
): Promise<InvoiceRecord> {
  const data = await apiFetch<{ invoice: InvoiceRecord }>(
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
  id: string,
  invoice: InvoiceRecord,
  token?: string | null
): Promise<InvoiceRecord> {
  const data = await apiFetch<{ invoice: InvoiceRecord }>(
    `/api/invoices/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify(invoice),
    }
  );
  return data.invoice;
}

export async function deleteInvoiceApi(
  id: string,
  token?: string | null
): Promise<void> {
  await apiFetch<{ deleted: boolean }>(
    `/api/invoices/${encodeURIComponent(id)}`,
    token,
    {
      method: 'DELETE',
    }
  );
}

export async function importInvoicesApi(
  invoices: InvoiceRecord[],
  token?: string | null
): Promise<InvoiceRecord[]> {
  const data = await apiFetch<{ invoices: InvoiceRecord[] }>(
    '/api/invoices/import',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ invoices }),
    }
  );
  return data.invoices;
}
