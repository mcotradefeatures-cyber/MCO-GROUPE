import React, { useMemo, useState } from 'react';
import {
  Download,
  Pencil,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { InvoiceRecord } from '../types/invoice';
import {
  buildCsvContent,
  calculateTotals,
  extractSavedClients,
  formatDateFR,
  formatMoney,
  getTodayISO,
} from '../utils/invoice';

interface DatabaseViewProps {
  invoices: InvoiceRecord[];
  onEditInvoice: (invoice: InvoiceRecord) => void;
  onQuickPrint: (invoice: InvoiceRecord) => void;
  onQuickPdf: (invoice: InvoiceRecord) => void;
  onDeleteInvoice: (id: string) => Promise<void>;
  onImportInvoices: (imported: InvoiceRecord[]) => Promise<void>;
  onGoToEditor: () => void;
  onExportJson: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function DatabaseView({
  invoices,
  onEditInvoice,
  onQuickPrint,
  onQuickPdf,
  onDeleteInvoice,
  onImportInvoices,
  onGoToEditor,
  onExportJson,
  onToast,
}: DatabaseViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [confirmTarget, setConfirmTarget] = useState<InvoiceRecord | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const stats = useMemo(() => {
    const total = invoices.length;
    const paid = invoices.filter((i) => i.status === 'Payée').length;
    const pending = invoices.filter((i) => i.status === 'En attente').length;
    const clients = extractSavedClients(invoices).length;
    return { total, paid, pending, clients };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.toLowerCase().trim();
    return invoices.filter((inv) => {
      const matchesStatus =
        statusFilter === 'ALL' || inv.status === statusFilter;
      const haystack = `${inv.number} ${inv.clientName} ${inv.date} ${formatDateFR(
        inv.date
      )}`.toLowerCase();
      return matchesStatus && (!q || haystack.includes(q));
    });
  }, [invoices, search, statusFilter]);

  const handleExportCsv = () => {
    if (invoices.length === 0) {
      onToast('Aucune facture à exporter.', 'error');
      return;
    }
    const csvContent = buildCsvContent(invoices);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MCO_GROUPE_Factures_${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Export CSV téléchargé.');
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        const list = Array.isArray(parsed) ? parsed : parsed.invoices || [];
        if (!Array.isArray(list)) {
          throw new Error('Format JSON invalide');
        }
        const validList = list.filter(
          (item): item is InvoiceRecord => Boolean(item && item.number)
        );
        await onImportInvoices(validList);
      } catch {
        onToast('Fichier JSON invalide.', 'error');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget?.id) return;
    setIsDeleting(true);
    try {
      await onDeleteInvoice(confirmTarget.id);
      setConfirmTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const statusTextClass = (status: string) => {
    if (status === 'Payée') return 'text-emerald-700 font-semibold';
    if (status === 'En attente') return 'text-amber-700 font-semibold';
    return 'text-zinc-500 font-medium';
  };

  return (
    <div className="space-y-5">
      {/* Statistiques */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500 font-medium">Total factures</p>
          <p className="text-2xl font-bold font-mono-num text-zinc-900 mt-1">
            {stats.total}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500 font-medium">Factures payées</p>
          <p className="text-2xl font-bold font-mono-num text-zinc-900 mt-1">
            {stats.paid}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500 font-medium">En attente</p>
          <p className="text-2xl font-bold font-mono-num text-zinc-900 mt-1">
            {stats.pending}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500 font-medium">
            Clients enregistrés
          </p>
          <p className="text-2xl font-bold font-mono-num text-zinc-900 mt-1">
            {stats.clients}
          </p>
        </div>
      </div>

      {/* Recherche, filtre & sauvegarde */}
      <div className="bg-white rounded-xl border border-zinc-200 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Rechercher une facture"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par numéro, client, date..."
              className="w-full pl-9 pr-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm focus:outline-none focus:border-zinc-900"
            />
          </div>

          <select
            aria-label="Filtrer par statut"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 min-h-[44px] rounded-lg border border-zinc-200 text-sm bg-white focus:outline-none focus:border-zinc-900"
          >
            <option value="ALL">Tous les statuts</option>
            <option value="Payée">Payée</option>
            <option value="En attente">En attente</option>
            <option value="Brouillon">Brouillon</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap"
          >
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap"
          >
            Sauvegarde JSON
          </button>
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>Importer JSON</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
          </label>
        </div>
      </div>

      {/* Liste / Tableau */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        {filteredInvoices.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <p className="text-sm font-medium text-zinc-700">
              Aucune facture trouvée dans la base de données
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Créez votre première facture dans l&apos;éditeur et cliquez sur «
              Enregistrer ».
            </p>
            <button
              type="button"
              onClick={onGoToEditor}
              className="mt-4 px-4 py-2 min-h-[40px] rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors"
            >
              Retourner à l&apos;éditeur
            </button>
          </div>
        ) : (
          <>
            {/* Vue Bureau : Tableau */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                    <th className="py-3.5 px-4 font-semibold">N° Facture</th>
                    <th className="py-3.5 px-4 font-semibold">Date</th>
                    <th className="py-3.5 px-4 font-semibold">Client</th>
                    <th className="py-3.5 px-4 font-semibold text-right">
                      Montant Total
                    </th>
                    <th className="py-3.5 px-4 font-semibold">Statut</th>
                    <th className="py-3.5 px-4 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredInvoices.map((inv) => {
                    const totals = calculateTotals(inv);
                    return (
                      <tr
                        key={inv.id ?? inv.number}
                        className="hover:bg-zinc-50/90 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono-num font-semibold text-zinc-900">
                          {inv.number}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600 text-sm">
                          {formatDateFR(inv.date)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-zinc-900">
                            {inv.clientName || 'Client non précisé'}
                          </div>
                          {(inv.clientPhone || inv.clientEmail) && (
                            <div className="text-xs text-zinc-500">
                              {inv.clientPhone || inv.clientEmail}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-zinc-900">
                          {formatMoney(totals.total, inv.currency || 'Ar')}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className={statusTextClass(inv.status)}>
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditInvoice(inv)}
                              aria-label={`Rééditer ${inv.number}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Rééditer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickPrint(inv)}
                              aria-label={`Imprimer ${inv.number}`}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 transition-colors"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickPdf(inv)}
                              aria-label={`Télécharger PDF ${inv.number}`}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 transition-colors"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(inv)}
                              aria-label={`Supprimer ${inv.number}`}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Vue Mobile : Cartes légères sans scroll horizontal */}
            <div className="md:hidden divide-y divide-zinc-200">
              {filteredInvoices.map((inv) => {
                const totals = calculateTotals(inv);
                return (
                  <div key={inv.id ?? inv.number} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-num text-sm font-bold text-zinc-900">
                          {inv.number}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {formatDateFR(inv.date)} ·{' '}
                          <span className={statusTextClass(inv.status)}>
                            {inv.status}
                          </span>
                        </p>
                      </div>
                      <p className="font-mono-num text-sm font-bold text-zinc-900">
                        {formatMoney(totals.total, inv.currency || 'Ar')}
                      </p>
                    </div>
                    <p className="text-sm font-medium text-zinc-800">
                      {inv.clientName || 'Client non précisé'}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onEditInvoice(inv)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Rééditer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickPrint(inv)}
                        aria-label={`Imprimer ${inv.number}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickPdf(inv)}
                        aria-label={`Télécharger PDF ${inv.number}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(inv)}
                        aria-label={`Supprimer ${inv.number}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modale de confirmation suppression */}
      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-zinc-200 max-w-sm w-full p-5 shadow-xl space-y-4">
            <h3
              id="confirm-modal-title"
              className="text-base font-bold text-zinc-900"
            >
              Supprimer la facture {confirmTarget.number} ?
            </h3>
            <p className="text-sm text-zinc-600">
              Cette action supprimera définitivement cette facture de votre base
              de données.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {isDeleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
