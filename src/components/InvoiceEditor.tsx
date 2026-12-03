import React, { useState } from 'react';
import {
  Download,
  FilePlus2,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  CompanySettings,
  CurrencyCode,
  InvoiceRecord,
  InvoiceStatus,
  SavedClient,
} from '../types/invoice';
import { CompanyLogo } from './CompanyLogo';
import { InvoiceA4Preview } from './InvoiceA4Preview';

interface InvoiceEditorProps {
  invoice: InvoiceRecord;
  company: CompanySettings;
  savedClients: SavedClient[];
  isEditingExisting: boolean;
  isExportingPdf: boolean;
  printAreaRef: React.RefObject<HTMLDivElement | null>;
  onUpdateField: <K extends keyof InvoiceRecord>(
    field: K,
    value: InvoiceRecord[K]
  ) => void;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onUpdateItem: (
    index: number,
    field: 'description' | 'qty' | 'price',
    value: string | number
  ) => void;
  onSelectSavedClient: (clientKey: string) => void;
  onNewInvoice: () => void;
  onDuplicateAsNew: () => void;
  onOpenCompanySettings: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
}

export function InvoiceEditor({
  invoice,
  company,
  savedClients,
  isEditingExisting,
  isExportingPdf,
  printAreaRef,
  onUpdateField,
  onAddItem,
  onRemoveItem,
  onUpdateItem,
  onSelectSavedClient,
  onNewInvoice,
  onDuplicateAsNew,
  onOpenCompanySettings,
  onPrint,
  onExportPdf,
}: InvoiceEditorProps) {
  const [mobilePane, setMobilePane] = useState<'form' | 'preview'>('form');

  const companyMeta = [company.address, company.phone, company.email]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4">
      {/* Mobile-only Saisie / Aperçu A4 switcher */}
      <div className="no-print xl:hidden flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-xl p-1.5">
        <div
          role="tablist"
          aria-label="Mode d'affichage éditeur"
          className="grid grid-cols-2 gap-1 flex-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'form'}
            onClick={() => setMobilePane('form')}
            className={`min-h-[44px] rounded-lg text-xs font-semibold ${
              mobilePane === 'form'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Saisie facture
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === 'preview'}
            onClick={() => setMobilePane('preview')}
            className={`min-h-[44px] rounded-lg text-xs font-semibold ${
              mobilePane === 'preview'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Aperçu A4 (2×A5)
          </button>
        </div>
        <button
          type="button"
          onClick={onNewInvoice}
          aria-label="Nouvelle facture"
          className="min-h-[44px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          <span className="hidden sm:inline">Nouvelle</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* COLONNE GAUCHE : FORMULAIRE DE SAISIE */}
        <div
          className={`no-print xl:col-span-6 space-y-4 ${
            mobilePane === 'preview' ? 'hidden xl:block' : 'block'
          }`}
        >
          {/* Résumé Émetteur */}
          <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full border border-zinc-200 bg-white p-0.5 flex-shrink-0">
                <CompanyLogo
                  name={company.name}
                  tagline={company.tagline}
                  customLogoDataUrl={company.customLogoDataUrl}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 truncate">
                  {company.name || 'MCO GROUPE'}
                </p>
                <p className="text-xs text-zinc-500 truncate">
                  {companyMeta || 'Renseignez vos coordonnées entreprise'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCompanySettings}
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-800 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Modifier</span>
            </button>
          </div>

          {/* Bannière mode réédition */}
          {isEditingExisting && (
            <div className="bg-zinc-900 text-white px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm">
                <span>Réédition : </span>
                <strong className="font-mono-num">{invoice.number}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDuplicateAsNew}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Dupliquer
                </button>
                <button
                  type="button"
                  onClick={onNewInvoice}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg bg-white text-zinc-900 hover:bg-zinc-100 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Nouvelle
                </button>
              </div>
            </div>
          )}

          {/* 1. Détails de la facture */}
          <section className="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-zinc-900">
                01. Détails de la facture
              </h2>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="currency-select"
                  className="text-xs text-zinc-500 whitespace-nowrap"
                >
                  Devise
                </label>
                <select
                  id="currency-select"
                  value={invoice.currency}
                  onChange={(e) =>
                    onUpdateField('currency', e.target.value as CurrencyCode)
                  }
                  className="text-xs font-medium bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-2 min-h-[40px] text-zinc-800 focus:outline-none focus:border-zinc-900"
                >
                  <option value="Ar">Ar (Ariary)</option>
                  <option value="€">€ (Euro)</option>
                  <option value="$">$ (USD)</option>
                  <option value="FCFA">FCFA</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="input-number"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Numéro de facture
                </label>
                <input
                  id="input-number"
                  type="text"
                  value={invoice.number}
                  onChange={(e) => onUpdateField('number', e.target.value)}
                  placeholder="FAC-2026-001"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num font-medium focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="input-status"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Statut
                </label>
                <select
                  id="input-status"
                  value={invoice.status}
                  onChange={(e) =>
                    onUpdateField('status', e.target.value as InvoiceStatus)
                  }
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm bg-white focus:outline-none focus:border-zinc-900"
                >
                  <option value="Payée">Payée</option>
                  <option value="En attente">En attente</option>
                  <option value="Brouillon">Brouillon</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="input-date"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Date d&apos;émission
                </label>
                <input
                  id="input-date"
                  type="date"
                  value={invoice.date}
                  onChange={(e) => onUpdateField('date', e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="input-dueDate"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Date d&apos;échéance
                </label>
                <input
                  id="input-dueDate"
                  type="date"
                  value={invoice.dueDate}
                  onChange={(e) => onUpdateField('dueDate', e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>

          {/* 2. Client */}
          <section className="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                02. Client
              </h2>
              <select
                aria-label="Clients enregistrés"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    onSelectSavedClient(e.target.value);
                    e.target.value = '';
                  }
                }}
                className="text-xs bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-2 min-h-[40px] text-zinc-700 max-w-[210px] focus:outline-none focus:border-zinc-900"
              >
                <option value="">-- Clients enregistrés --</option>
                {savedClients.map((client) => (
                  <option key={client.key} value={client.key}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label
                  htmlFor="input-clientName"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Nom du client ou Entreprise
                </label>
                <input
                  id="input-clientName"
                  type="text"
                  list="clients-datalist"
                  value={invoice.clientName}
                  onChange={(e) => onUpdateField('clientName', e.target.value)}
                  placeholder="Ex: Société RAVINALA SARL"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
                <datalist id="clients-datalist">
                  {savedClients.map((c) => (
                    <option key={c.key} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label
                  htmlFor="input-clientPhone"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Téléphone
                </label>
                <input
                  id="input-clientPhone"
                  type="text"
                  value={invoice.clientPhone}
                  onChange={(e) => onUpdateField('clientPhone', e.target.value)}
                  placeholder="+261 34 00 000 00"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="input-clientEmail"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Email ou NIF / STAT
                </label>
                <input
                  id="input-clientEmail"
                  type="text"
                  value={invoice.clientEmail}
                  onChange={(e) => onUpdateField('clientEmail', e.target.value)}
                  placeholder="client@exemple.mg"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="input-clientAddress"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Adresse
                </label>
                <input
                  id="input-clientAddress"
                  type="text"
                  value={invoice.clientAddress}
                  onChange={(e) =>
                    onUpdateField('clientAddress', e.target.value)
                  }
                  placeholder="Lot II M 45, Antananarivo 101"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>

          {/* 3. Articles & Prestations */}
          <section className="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                03. Articles &amp; Prestations
              </h2>
              <button
                type="button"
                onClick={onAddItem}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter une ligne</span>
              </button>
            </div>

            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg overflow-hidden">
              {invoice.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-zinc-50/70 p-2.5"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <input
                      type="text"
                      aria-label={`Désignation ligne ${idx + 1}`}
                      value={item.description}
                      onChange={(e) =>
                        onUpdateItem(idx, 'description', e.target.value)
                      }
                      placeholder="Désignation de l'article ou prestation"
                      className="w-full px-2.5 py-2 min-h-[40px] rounded-lg border border-zinc-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label={`Quantité ligne ${idx + 1}`}
                      value={item.qty}
                      onChange={(e) =>
                        onUpdateItem(
                          idx,
                          'qty',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      placeholder="Qté"
                      className="w-full px-2 py-2 min-h-[40px] rounded-lg border border-zinc-200 bg-white text-xs sm:text-sm text-center font-mono-num focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label={`Prix unitaire ligne ${idx + 1}`}
                      value={item.price}
                      onChange={(e) =>
                        onUpdateItem(
                          idx,
                          'price',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      placeholder="Prix unitaire"
                      className="w-full px-2.5 py-2 min-h-[40px] rounded-lg border border-zinc-200 bg-white text-xs sm:text-sm text-right font-mono-num focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(idx)}
                      aria-label={`Supprimer la ligne ${idx + 1}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="input-discount"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Remise globale (%)
                </label>
                <input
                  id="input-discount"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={invoice.discount}
                  onChange={(e) =>
                    onUpdateField('discount', parseFloat(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="input-tax"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  TVA / Taxe (%)
                </label>
                <input
                  id="input-tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={invoice.tax}
                  onChange={(e) =>
                    onUpdateField('tax', parseFloat(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="input-notes"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Notes / Conditions de règlement
                </label>
                <textarea
                  id="input-notes"
                  rows={2}
                  value={invoice.notes}
                  onChange={(e) => onUpdateField('notes', e.target.value)}
                  placeholder="Merci pour votre confiance..."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>
        </div>

        {/* COLONNE DROITE : APERÇU 2 × A5 SUR A4 PAYSAGE */}
        <div
          className={`print-reset xl:col-span-6 xl:sticky xl:top-20 space-y-3 ${
            mobilePane === 'form' ? 'hidden xl:block' : 'block'
          }`}
        >
          <div className="no-print bg-white rounded-xl border border-zinc-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-600">
              <span className="font-semibold text-zinc-900">
                Aperçu 2 × A5
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">297 × 210 mm</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onNewInvoice}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Nouvelle</span>
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer</span>
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={onExportPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isExportingPdf ? 'Génération PDF...' : 'Télécharger PDF'}
                </span>
              </button>
            </div>
          </div>

          <InvoiceA4Preview
            invoice={invoice}
            company={company}
            printAreaRef={printAreaRef}
          />
        </div>
      </div>
    </div>
  );
}
