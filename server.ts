import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  type CompanySettingsPayload,
  createSharedInvoice,
  deleteSharedInvoice,
  getSharedCompanySettings,
  type InvoiceItemPayload,
  type InvoicePayload,
  listAllSharedInvoices,
  updateSharedInvoice,
  upsertSharedCompanySettings,
} from './src/db/invoices.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAuth,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_STATUSES = new Set(['Payée', 'En attente', 'Brouillon']);
const ALLOWED_CURRENCIES = new Set(['Ar', '€', '$', 'FCFA']);

function cleanStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanNum(val: unknown, min = 0, max = 1e12, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanLogoDataUrl(val: unknown): string {
  if (typeof val !== 'string' || !val.trim()) return '';
  const trimmed = val.trim();
  const commaIdx = trimmed.indexOf(',');
  const normalized =
    commaIdx > -1
      ? `${trimmed.slice(0, commaIdx + 1)}${trimmed.slice(commaIdx + 1).replace(/\s+/g, '')}`
      : trimmed;
  if (normalized.length > 1_500_000) {
    throw new Error('Logo image exceeds maximum allowed size.');
  }
  const allowedPrefix =
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
  if (!allowedPrefix.test(normalized)) {
    throw new Error('Invalid logo image format.');
  }
  return normalized;
}

function sanitizeCompanyPayload(body: Record<string, unknown>): CompanySettingsPayload {
  const currency = cleanStr(body.defaultCurrency, 10);
  return {
    name: cleanStr(body.name, 120) || 'MCO GROUPE',
    tagline: cleanStr(body.tagline, 180),
    phone: cleanStr(body.phone, 80),
    email: cleanStr(body.email, 120),
    website: cleanStr(body.website, 120),
    address: cleanStr(body.address, 240),
    nif: cleanStr(body.nif, 80),
    stat: cleanStr(body.stat, 80),
    rcs: cleanStr(body.rcs, 80),
    bankDetails: cleanStr(body.bankDetails, 600),
    footerNote: cleanStr(body.footerNote, 240),
    invoicePrefix: (cleanStr(body.invoicePrefix, 20) || 'FAC').toUpperCase(),
    defaultCurrency: ALLOWED_CURRENCIES.has(currency) ? currency : 'Ar',
    defaultTax: cleanNum(body.defaultTax, 0, 100, 0),
    customLogoDataUrl: cleanLogoDataUrl(body.customLogoDataUrl),
  };
}

function sanitizeInvoicePayload(body: Record<string, unknown>): InvoicePayload {
  const number = cleanStr(body.number, 60);
  if (!number) {
    throw new Error('Le numéro de facture est requis.');
  }
  const status = cleanStr(body.status, 30);
  const currency = cleanStr(body.currency, 10);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items: InvoiceItemPayload[] = rawItems.slice(0, 100).map((item) => {
    const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      description: cleanStr(record.description, 300),
      qty: cleanNum(record.qty, 0, 1_000_000, 0),
      price: cleanNum(record.price, 0, 1e12, 0),
    };
  });

  return {
    number,
    status: ALLOWED_STATUSES.has(status) ? status : 'Payée',
    date: cleanStr(body.date, 20) || new Date().toISOString().split('T')[0],
    dueDate: cleanStr(body.dueDate, 20),
    currency: ALLOWED_CURRENCIES.has(currency) ? currency : 'Ar',
    clientName: cleanStr(body.clientName, 180),
    clientPhone: cleanStr(body.clientPhone, 80),
    clientEmail: cleanStr(body.clientEmail, 140),
    clientAddress: cleanStr(body.clientAddress, 260),
    discount: cleanNum(body.discount, 0, 100, 0),
    tax: cleanNum(body.tax, 0, 100, 0),
    notes: cleanStr(body.notes, 1000),
    items: items.length > 0 ? items : [{ description: '', qty: 1, price: 0 }],
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('etag', false);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({
      uid: req.user?.uid,
      email: req.user?.email ?? '',
      name: req.user?.name ?? '',
    });
  });

  app.get('/api/company', optionalAuth, async (_req: AuthRequest, res: Response) => {
    try {
      const settings = await getSharedCompanySettings();
      res.json({ settings });
    } catch (error) {
      console.error('GET /api/company failed:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des paramètres.' });
    }
  });

  app.put('/api/company', optionalAuth, async (req: AuthRequest, res: Response) => {
    let payload: CompanySettingsPayload;
    try {
      payload = sanitizeCompanyPayload(
        (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Données invalides.';
      return res.status(400).json({ error: message });
    }

    try {
      const saved = await upsertSharedCompanySettings(payload);
      res.json({ settings: saved });
    } catch (error) {
      console.error('PUT /api/company failed:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Impossible de sauvegarder les paramètres entreprise.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/invoices', optionalAuth, async (_req: AuthRequest, res: Response) => {
    try {
      const list = await listAllSharedInvoices();
      res.json({ invoices: list });
    } catch (error) {
      console.error('GET /api/invoices failed:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des factures.' });
    }
  });

  app.post('/api/invoices', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const payload = sanitizeInvoicePayload(
        (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
      );
      const created = await createSharedInvoice(req.dbUserId, payload);
      res.status(201).json({ invoice: created });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la création.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/invoices/import', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const rawList = Array.isArray(req.body?.invoices) ? req.body.invoices : [];
      const createdInvoices = [];
      for (const item of rawList.slice(0, 200)) {
        if (!item || typeof item !== 'object') continue;
        const payload = sanitizeInvoicePayload(item as Record<string, unknown>);
        const created = await createSharedInvoice(req.dbUserId, payload);
        createdInvoices.push(created);
      }
      res.status(201).json({ importedCount: createdInvoices.length, invoices: createdInvoices });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de l’importation.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/invoices/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
    const invoiceId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return res.status(400).json({ error: 'Identifiant de facture invalide.' });
    }

    try {
      const payload = sanitizeInvoicePayload(
        (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
      );
      const updated = await updateSharedInvoice(invoiceId, payload);
      if (!updated) {
        return res.status(404).json({ error: 'Facture introuvable.' });
      }
      res.json({ invoice: updated });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la mise à jour.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/invoices/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
    const invoiceId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return res.status(400).json({ error: 'Identifiant de facture invalide.' });
    }

    try {
      const ok = await deleteSharedInvoice(invoiceId);
      if (!ok) {
        return res.status(404).json({ error: 'Facture introuvable.' });
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('DELETE /api/invoices/:id failed:', error);
      res.status(500).json({ error: 'Erreur lors de la suppression.' });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.RAILWAY_ENVIRONMENT) ||
    Boolean(process.env.RAILWAY_PROJECT_ID);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res
          .status(503)
          .send('Application build missing. Please run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
