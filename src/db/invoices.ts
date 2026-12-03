import { asc, desc, eq, inArray } from 'drizzle-orm';
import { db, ensureSchemaReady } from './index.ts';
import { companySettings, invoiceItems, invoices } from './schema.ts';
import { getSharedWorkspaceUserId } from './users.ts';

export interface CompanySettingsPayload {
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
  defaultCurrency: string;
  defaultTax: number;
  customLogoDataUrl: string;
}

export interface InvoiceItemPayload {
  description: string;
  qty: number;
  price: number;
}

export interface InvoicePayload {
  number: string;
  status: string;
  date: string;
  dueDate: string;
  currency: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientAddress: string;
  discount: number;
  tax: number;
  notes: string;
  items: InvoiceItemPayload[];
}

export async function getSharedCompanySettings() {
  try {
    const sharedUserId = await getSharedWorkspaceUserId();
    const sharedRows = await db
      .select()
      .from(companySettings)
      .where(eq(companySettings.userId, sharedUserId));
    if (sharedRows[0]) {
      return sharedRows[0];
    }

    const fallbackRows = await db
      .select()
      .from(companySettings)
      .orderBy(desc(companySettings.updatedAt), desc(companySettings.id))
      .limit(1);
    return fallbackRows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getSharedCompanySettings:', error);
    throw new Error('Impossible de charger les paramètres entreprise.', {
      cause: error,
    });
  }
}

export async function upsertSharedCompanySettings(data: CompanySettingsPayload) {
  try {
    const sharedUserId = await getSharedWorkspaceUserId();
    const now = new Date();
    const result = await db
      .insert(companySettings)
      .values({
        userId: sharedUserId,
        name: data.name,
        tagline: data.tagline,
        phone: data.phone,
        email: data.email,
        website: data.website,
        address: data.address,
        nif: data.nif,
        stat: data.stat,
        rcs: data.rcs,
        bankDetails: data.bankDetails,
        footerNote: data.footerNote,
        invoicePrefix: data.invoicePrefix,
        defaultCurrency: data.defaultCurrency,
        defaultTax: data.defaultTax,
        customLogoDataUrl: data.customLogoDataUrl,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: companySettings.userId,
        set: {
          name: data.name,
          tagline: data.tagline,
          phone: data.phone,
          email: data.email,
          website: data.website,
          address: data.address,
          nif: data.nif,
          stat: data.stat,
          rcs: data.rcs,
          bankDetails: data.bankDetails,
          footerNote: data.footerNote,
          invoicePrefix: data.invoicePrefix,
          defaultCurrency: data.defaultCurrency,
          defaultTax: data.defaultTax,
          customLogoDataUrl: data.customLogoDataUrl,
          updatedAt: now,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in upsertSharedCompanySettings:', error);
    throw new Error('Impossible de sauvegarder les paramètres entreprise.', {
      cause: error,
    });
  }
}

export async function listAllSharedInvoices() {
  try {
    await ensureSchemaReady();
    const invoiceRows = await db
      .select()
      .from(invoices)
      .orderBy(desc(invoices.updatedAt), desc(invoices.id));

    if (invoiceRows.length === 0) return [];

    const invoiceIds = invoiceRows.map((inv) => inv.id);
    const itemsRows = await db
      .select()
      .from(invoiceItems)
      .where(inArray(invoiceItems.invoiceId, invoiceIds))
      .orderBy(asc(invoiceItems.sortOrder), asc(invoiceItems.id));

    const itemsByInvoice = new Map<number, InvoiceItemPayload[]>();
    for (const row of itemsRows) {
      const list = itemsByInvoice.get(row.invoiceId) ?? [];
      list.push({
        description: row.description,
        qty: row.qty,
        price: row.price,
      });
      itemsByInvoice.set(row.invoiceId, list);
    }

    return invoiceRows.map((inv) => ({
      id: String(inv.id),
      number: inv.number,
      status: inv.status,
      date: inv.date,
      dueDate: inv.dueDate,
      currency: inv.currency,
      clientName: inv.clientName,
      clientPhone: inv.clientPhone,
      clientEmail: inv.clientEmail,
      clientAddress: inv.clientAddress,
      discount: inv.discount,
      tax: inv.tax,
      notes: inv.notes,
      items: itemsByInvoice.get(inv.id) ?? [],
      createdAt: inv.createdAt?.toISOString() ?? undefined,
      updatedAt: inv.updatedAt?.toISOString() ?? undefined,
    }));
  } catch (error) {
    console.error('Database query failed in listAllSharedInvoices:', error);
    throw new Error('Impossible de charger les factures.', { cause: error });
  }
}

export async function createSharedInvoice(
  actorUserId: number | undefined,
  payload: InvoicePayload
) {
  try {
    const ownerId = actorUserId ?? (await getSharedWorkspaceUserId());
    return await db.transaction(async (tx) => {
      const now = new Date();
      const [inserted] = await tx
        .insert(invoices)
        .values({
          userId: ownerId,
          number: payload.number,
          status: payload.status,
          date: payload.date,
          dueDate: payload.dueDate,
          currency: payload.currency,
          clientName: payload.clientName,
          clientPhone: payload.clientPhone,
          clientEmail: payload.clientEmail,
          clientAddress: payload.clientAddress,
          discount: payload.discount,
          tax: payload.tax,
          notes: payload.notes,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const cleanItems = payload.items.length
        ? payload.items
        : [{ description: '', qty: 1, price: 0 }];

      await tx.insert(invoiceItems).values(
        cleanItems.map((item, idx) => ({
          invoiceId: inserted.id,
          sortOrder: idx,
          description: item.description,
          qty: item.qty,
          price: item.price,
        }))
      );

      return {
        id: String(inserted.id),
        number: inserted.number,
        status: inserted.status,
        date: inserted.date,
        dueDate: inserted.dueDate,
        currency: inserted.currency,
        clientName: inserted.clientName,
        clientPhone: inserted.clientPhone,
        clientEmail: inserted.clientEmail,
        clientAddress: inserted.clientAddress,
        discount: inserted.discount,
        tax: inserted.tax,
        notes: inserted.notes,
        items: cleanItems,
        createdAt: inserted.createdAt?.toISOString(),
        updatedAt: inserted.updatedAt?.toISOString(),
      };
    });
  } catch (error) {
    console.error('Database query failed in createSharedInvoice:', error);
    throw new Error('Impossible de créer la facture.', { cause: error });
  }
}

export async function updateSharedInvoice(
  invoiceId: number,
  payload: InvoicePayload
) {
  try {
    await ensureSchemaReady();
    return await db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(invoices)
        .set({
          number: payload.number,
          status: payload.status,
          date: payload.date,
          dueDate: payload.dueDate,
          currency: payload.currency,
          clientName: payload.clientName,
          clientPhone: payload.clientPhone,
          clientEmail: payload.clientEmail,
          clientAddress: payload.clientAddress,
          discount: payload.discount,
          tax: payload.tax,
          notes: payload.notes,
          updatedAt: now,
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      if (!updated) {
        return null;
      }

      await tx
        .delete(invoiceItems)
        .where(eq(invoiceItems.invoiceId, updated.id));

      const cleanItems = payload.items.length
        ? payload.items
        : [{ description: '', qty: 1, price: 0 }];

      await tx.insert(invoiceItems).values(
        cleanItems.map((item, idx) => ({
          invoiceId: updated.id,
          sortOrder: idx,
          description: item.description,
          qty: item.qty,
          price: item.price,
        }))
      );

      return {
        id: String(updated.id),
        number: updated.number,
        status: updated.status,
        date: updated.date,
        dueDate: updated.dueDate,
        currency: updated.currency,
        clientName: updated.clientName,
        clientPhone: updated.clientPhone,
        clientEmail: updated.clientEmail,
        clientAddress: updated.clientAddress,
        discount: updated.discount,
        tax: updated.tax,
        notes: updated.notes,
        items: cleanItems,
        createdAt: updated.createdAt?.toISOString(),
        updatedAt: updated.updatedAt?.toISOString(),
      };
    });
  } catch (error) {
    console.error('Database query failed in updateSharedInvoice:', error);
    throw new Error('Impossible de mettre à jour la facture.', {
      cause: error,
    });
  }
}

export async function deleteSharedInvoice(invoiceId: number) {
  try {
    await ensureSchemaReady();
    const deleted = await db
      .delete(invoices)
      .where(eq(invoices.id, invoiceId))
      .returning({ id: invoices.id });

    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteSharedInvoice:', error);
    throw new Error('Impossible de supprimer la facture.', { cause: error });
  }
}
