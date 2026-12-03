import React from 'react';
import { Check } from 'lucide-react';
import { CompanySettings, CurrencyCode } from '../types/invoice';
import { CompanyLogo } from './CompanyLogo';

interface CompanySettingsViewProps {
  company: CompanySettings;
  isSaving: boolean;
  onUpdateField: <K extends keyof CompanySettings>(
    field: K,
    value: CompanySettings[K]
  ) => void;
  onResetDefaults: () => void;
  onSaveAndReturn: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function CompanySettingsView({
  company,
  isSaving,
  onUpdateField,
  onResetDefaults,
  onSaveAndReturn,
  onToast,
}: CompanySettingsViewProps) {
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Veuillez choisir un fichier image valide.', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > 8_000_000) {
      onToast('Image trop volumineuse (maximum 8 Mo).', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      onToast("Impossible de lire l'image sélectionnée.", 'error');
    };
    reader.onload = (ev) => {
      const rawDataUrl = String(ev.target?.result || '');
      if (!rawDataUrl) return;

      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 512;
          const natW = img.naturalWidth || img.width || maxDim;
          const natH = img.naturalHeight || img.height || maxDim;
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          const width = Math.max(1, Math.round(natW * scale));
          const height = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            onUpdateField('customLogoDataUrl', rawDataUrl);
            onToast('Logo personnalisé importé.');
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          let optimized = canvas.toDataURL('image/png');
          if (optimized.length > 450_000) {
            optimized = canvas.toDataURL('image/webp', 0.88);
          }
          if (optimized.length > 450_000) {
            optimized = canvas.toDataURL('image/jpeg', 0.86);
          }
          onUpdateField('customLogoDataUrl', optimized);
          onToast('Logo personnalisé importé.');
        } catch {
          onToast("Impossible de traiter l'image du logo.", 'error');
        }
      };
      img.onerror = () => {
        onToast("Format d'image non pris en charge.", 'error');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-900">
            Paramètres &amp; Informations de MCO GROUPE
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Vos informations sont appliquées automatiquement à vos factures A4.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-200 text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap"
          >
            Réinitialiser
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveAndReturn}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>{isSaving ? 'Enregistrement...' : 'Enregistrer et voir'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
          <section className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Logo de l&apos;entreprise
            </h3>
            <div className="flex flex-col items-center justify-center p-6 bg-zinc-50 rounded-xl border border-dashed border-zinc-300">
              <div className="w-36 h-36 flex items-center justify-center">
                <CompanyLogo
                  name={company.name}
                  tagline={company.tagline}
                  customLogoDataUrl={company.customLogoDataUrl}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className="w-full text-center cursor-pointer px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-white transition-colors">
                Importer une image de logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
              </label>
              {company.customLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateField('customLogoDataUrl', '');
                    onToast('Logo vectoriel restauré.');
                  }}
                  className="w-full px-4 py-2 min-h-[40px] rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
                >
                  Restaurer le logo vectoriel
                </button>
              )}
            </div>
          </section>

          <section className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Valeurs par défaut des factures
            </h3>
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="company-invoicePrefix"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Préfixe de numérotation
                </label>
                <input
                  id="company-invoicePrefix"
                  type="text"
                  value={company.invoicePrefix}
                  onChange={(e) =>
                    onUpdateField('invoicePrefix', e.target.value)
                  }
                  placeholder="FAC"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="company-defaultCurrency"
                    className="block text-xs font-medium text-zinc-600 mb-1"
                  >
                    Devise par défaut
                  </label>
                  <select
                    id="company-defaultCurrency"
                    value={company.defaultCurrency}
                    onChange={(e) =>
                      onUpdateField(
                        'defaultCurrency',
                        e.target.value as CurrencyCode
                      )
                    }
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm bg-white focus:outline-none focus:border-zinc-900"
                  >
                    <option value="Ar">Ar (Ariary)</option>
                    <option value="€">€ (Euro)</option>
                    <option value="$">$ (USD)</option>
                    <option value="FCFA">FCFA</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="company-defaultTax"
                    className="block text-xs font-medium text-zinc-600 mb-1"
                  >
                    TVA par défaut (%)
                  </label>
                  <input
                    id="company-defaultTax"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={company.defaultTax}
                    onChange={(e) =>
                      onUpdateField(
                        'defaultTax',
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="lg:col-span-8 space-y-5">
          <section className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Identité &amp; Coordonnées
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="company-name"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Nom de l&apos;entreprise
                </label>
                <input
                  id="company-name"
                  type="text"
                  value={company.name}
                  onChange={(e) => onUpdateField('name', e.target.value)}
                  placeholder="MCO GROUPE"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-semibold focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-tagline"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Slogan / Sous-titre du logo
                </label>
                <input
                  id="company-tagline"
                  type="text"
                  value={company.tagline}
                  onChange={(e) => onUpdateField('tagline', e.target.value)}
                  placeholder="PRODUITS LOCAUX • LOGICIELS • MARKETING"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-phone"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Téléphone(s)
                </label>
                <input
                  id="company-phone"
                  type="text"
                  value={company.phone}
                  onChange={(e) => onUpdateField('phone', e.target.value)}
                  placeholder="+261 34 00 000 00"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-email"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Adresse Email
                </label>
                <input
                  id="company-email"
                  type="email"
                  value={company.email}
                  onChange={(e) => onUpdateField('email', e.target.value)}
                  placeholder="contact@mcogroupe.mg"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-website"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Site Web
                </label>
                <input
                  id="company-website"
                  type="text"
                  value={company.website}
                  onChange={(e) => onUpdateField('website', e.target.value)}
                  placeholder="www.mcogroupe.mg"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-address"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Adresse physique / Siège social
                </label>
                <input
                  id="company-address"
                  type="text"
                  value={company.address}
                  onChange={(e) => onUpdateField('address', e.target.value)}
                  placeholder="Antananarivo, Madagascar"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Informations Fiscales (NIF / STAT / RCS)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="company-nif"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  NIF
                </label>
                <input
                  id="company-nif"
                  type="text"
                  value={company.nif}
                  onChange={(e) => onUpdateField('nif', e.target.value)}
                  placeholder="0000000000"
                  className="w-full px-3.5 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-stat"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  STAT
                </label>
                <input
                  id="company-stat"
                  type="text"
                  value={company.stat}
                  onChange={(e) => onUpdateField('stat', e.target.value)}
                  placeholder="00000 00 0000 0 00000"
                  className="w-full px-3.5 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-rcs"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  RCS
                </label>
                <input
                  id="company-rcs"
                  type="text"
                  value={company.rcs}
                  onChange={(e) => onUpdateField('rcs', e.target.value)}
                  placeholder="2026 B 00000"
                  className="w-full px-3.5 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm font-mono-num focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Règlement &amp; Mentions de pied de page
            </h3>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label
                  htmlFor="company-bankDetails"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  RIB / Coordonnées Bancaires / Mobile Money
                </label>
                <textarea
                  id="company-bankDetails"
                  rows={2}
                  value={company.bankDetails}
                  onChange={(e) => onUpdateField('bankDetails', e.target.value)}
                  placeholder="Ex: BNI Madagascar : 00005 00001 ... | MVola : 034 00 000 00"
                  className="w-full px-3.5 py-2 rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label
                  htmlFor="company-footerNote"
                  className="block text-xs font-medium text-zinc-600 mb-1"
                >
                  Mentions légales en pied de page A4
                </label>
                <input
                  id="company-footerNote"
                  type="text"
                  value={company.footerNote}
                  onChange={(e) => onUpdateField('footerNote', e.target.value)}
                  placeholder="MCO GROUPE — Produits locaux • Logiciels • Marketing"
                  className="w-full px-3.5 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
