import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Building2,
  Check,
  Database,
  FileEdit,
  LogIn,
  LogOut,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InvoiceEditor } from './components/InvoiceEditor';
import {
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  InvoiceRecord,
} from './types/invoice';
import {
  createEmptyInvoice,
  extractSavedClients,
  generateNextInvoiceNumber,
  getTodayISO,
  validateInvoiceForSave,
} from './utils/invoice';
import {
  createInvoiceApi,
  deleteInvoiceApi,
  fetchCompanySettingsApi,
  fetchInvoicesApi,
  importInvoicesApi,
  loadLocalCompanySettings,
  loadLocalInvoices,
  saveCompanySettingsApi,
  saveLocalCompanySettings,
  saveLocalInvoices,
  updateInvoiceApi,
} from './services/api';

const DatabaseView = lazy(() =>
  import('./components/DatabaseView').then((m) => ({ default: m.DatabaseView }))
);

const CompanySettingsView = lazy(() =>
  import('./components/CompanySettingsView').then((m) => ({
    default: m.CompanySettingsView,
  }))
);

type ActiveTab = 'editor' | 'database' | 'company';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error';
}

function BillingAppShell() {
  const { user, loading: authLoading, signInWithGoogle, signOutUser, getFreshToken } =
    useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [company, setCompany] = useState<CompanySettings>(() =>
    loadLocalCompanySettings()
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    loadLocalInvoices()
  );
  const [currentInvoice, setCurrentInvoice] = useState<InvoiceRecord>(() =>
    createEmptyInvoice(loadLocalInvoices(), loadLocalCompanySettings())
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const toastIdRef = useRef(1);

  const showToast = useCallback(
    (text: string, type: 'success' | 'error' = 'success') => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev, { id, text, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Sync data from PostgreSQL when authenticated
  useEffect(() => {
    let cancelled = false;

    async function loadRemoteData() {
      if (!user) return;
      setIsSyncing(true);
      try {
        const token = await getFreshToken();
        if (!token || cancelled) return;

        const [remoteCompany, remoteInvoices] = await Promise.all([
          fetchCompanySettingsApi(token),
          fetchInvoicesApi(token),
        ]);

        if (cancelled) return;

        if (remoteCompany) {
          const mergedCompany = { ...DEFAULT_COMPANY_SETTINGS, ...remoteCompany };
          setCompany(mergedCompany);
          saveLocalCompanySettings(mergedCompany);
        }

        setInvoices(remoteInvoices);
        saveLocalInvoices(remoteInvoices);
        setCurrentInvoice((prev) =>
          prev.id
            ? prev
            : createEmptyInvoice(
                remoteInvoices,
                remoteCompany ?? company
              )
        );
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Impossible de charger les données PostgreSQL.';
          showToast(msg, 'error');
        }
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    }

    loadRemoteData();
    return () => {
      cancelled = true;
    };
  }, [user, getFreshToken, showToast]);

  const savedClients = useMemo(
    () => extractSavedClients(invoices),
    [invoices]
  );

  const handleUpdateInvoiceField = useCallback(
    <K extends keyof InvoiceRecord>(field: K, value: InvoiceRecord[K]) => {
      setCurrentInvoice((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleAddItem = useCallback(() => {
    setCurrentInvoice((prev) => ({
      ...prev,
      items: [...prev.items, { description: '', qty: 1, price: 0 }],
    }));
  }, []);

  const handleRemoveItem = useCallback((index: number) => {
    setCurrentInvoice((prev) => {
      if (prev.items.length <= 1) {
        return { ...prev, items: [{ description: '', qty: 1, price: 0 }] };
      }
      return {
        ...prev,
        items: prev.items.filter((_, idx) => idx !== index),
      };
    });
  }, []);

  const handleUpdateItem = useCallback(
    (
      index: number,
      field: 'description' | 'qty' | 'price',
      value: string | number
    ) => {
      setCurrentInvoice((prev) => ({
        ...prev,
        items: prev.items.map((item, idx) =>
          idx === index ? { ...item, [field]: value } : item
        ),
      }));
    },
    []
  );

  const handleSelectSavedClient = useCallback(
    (clientKey: string) => {
      const client = savedClients.find((c) => c.key === clientKey);
      if (!client) return;
      setCurrentInvoice((prev) => ({
        ...prev,
        clientName: client.name,
        clientPhone: client.phone,
        clientEmail: client.email,
        clientAddress: client.address,
      }));
      showToast(`Coordonnées de "${client.name}" chargées.`);
    },
    [savedClients, showToast]
  );

  const handleNewInvoice = useCallback(() => {
    setCurrentInvoice(createEmptyInvoice(invoices, company));
  }, [invoices, company]);

  const handleDuplicateAsNew = useCallback(() => {
    setCurrentInvoice((prev) => ({
      ...prev,
      id: null,
      number: generateNextInvoiceNumber(invoices, company.invoicePrefix),
      date: getTodayISO(),
    }));
    showToast('Facture dupliquée en brouillon.');
  }, [invoices, company.invoicePrefix, showToast]);

  const handleSaveCurrentInvoice = useCallback(async () => {
    const validationErr = validateInvoiceForSave(currentInvoice);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }

    setIsSaving(true);
    try {
      const token = user ? await getFreshToken() : null;
      if (token) {
        if (currentInvoice.id && /^\d+$/.test(currentInvoice.id)) {
          const updated = await updateInvoiceApi(
            token,
            currentInvoice.id,
            currentInvoice
          );
          const nextList = invoices.map((inv) =>
            inv.id === updated.id ? updated : inv
          );
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          setCurrentInvoice(updated);
          showToast(`Facture ${updated.number} mise à jour.`);
        } else {
          const created = await createInvoiceApi(token, currentInvoice);
          const nextList = [created, ...invoices];
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          setCurrentInvoice(created);
          showToast(`Facture ${created.number} enregistrée.`);
        }
      } else {
        const nowIso = new Date().toISOString();
        if (currentInvoice.id) {
          const updated: InvoiceRecord = {
            ...currentInvoice,
            updatedAt: nowIso,
          };
          const nextList = invoices.map((inv) =>
            inv.id === currentInvoice.id ? updated : inv
          );
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          setCurrentInvoice(updated);
          showToast(`Facture ${updated.number} mise à jour.`);
        } else {
          const newId = `local_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 6)}`;
          const created: InvoiceRecord = {
            ...currentInvoice,
            id: newId,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          const nextList = [created, ...invoices];
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          setCurrentInvoice(created);
          showToast(`Facture ${created.number} enregistrée.`);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Échec de l'enregistrement.";
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  }, [currentInvoice, invoices, user, getFreshToken, showToast]);

  const handleUpdateCompanyField = useCallback(
    <K extends keyof CompanySettings>(field: K, value: CompanySettings[K]) => {
      setCompany((prev) => {
        const next = { ...prev, [field]: value };
        saveLocalCompanySettings(next);
        return next;
      });
    },
    []
  );

  const handleResetCompanyDefaults = useCallback(() => {
    const defaults = { ...DEFAULT_COMPANY_SETTINGS };
    setCompany(defaults);
    saveLocalCompanySettings(defaults);
    showToast('Informations MCO GROUPE réinitialisées.');
  }, [showToast]);

  const handleSaveCompanyAndReturn = useCallback(async () => {
    setIsSaving(true);
    try {
      saveLocalCompanySettings(company);
      const token = user ? await getFreshToken() : null;
      if (token) {
        await saveCompanySettingsApi(token, company);
      }
      setActiveTab('editor');
      showToast('Informations entreprise enregistrées.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erreur lors de la sauvegarde entreprise.';
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  }, [company, user, getFreshToken, showToast]);

  const handleDeleteInvoice = useCallback(
    async (id: string) => {
      try {
        const token = user ? await getFreshToken() : null;
        if (token && /^\d+$/.test(id)) {
          await deleteInvoiceApi(token, id);
        }
        const nextList = invoices.filter((inv) => inv.id !== id);
        setInvoices(nextList);
        saveLocalInvoices(nextList);
        if (currentInvoice.id === id) {
          setCurrentInvoice((prev) => ({ ...prev, id: null }));
        }
        showToast('Facture supprimée.');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la suppression.';
        showToast(msg, 'error');
      }
    },
    [invoices, currentInvoice.id, user, getFreshToken, showToast]
  );

  const handleImportInvoices = useCallback(
    async (imported: InvoiceRecord[]) => {
      if (imported.length === 0) {
        showToast('Aucune facture valide trouvée.', 'error');
        return;
      }
      try {
        const token = user ? await getFreshToken() : null;
        if (token) {
          const created = await importInvoicesApi(token, imported);
          const nextList = [...created, ...invoices];
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          showToast(`${created.length} facture(s) importée(s).`);
        } else {
          const normalized = imported.map((inv, idx) => ({
            ...inv,
            id: `local_${Date.now()}_${idx}`,
          }));
          const nextList = [...normalized, ...invoices];
          setInvoices(nextList);
          saveLocalInvoices(nextList);
          showToast(`${normalized.length} facture(s) importée(s).`);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Erreur lors de l'importation.";
        showToast(msg, 'error');
      }
    },
    [invoices, user, getFreshToken, showToast]
  );

  const handlePrint = useCallback(() => {
    setActiveTab('editor');
    const prevTitle = document.title;
    const safeClient = currentInvoice.clientName.trim()
      ? ` - ${currentInvoice.clientName.trim()}`
      : '';
    document.title = `${currentInvoice.number || 'Facture'}${safeClient}`;

    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);

    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
        setTimeout(restore, 1000);
      }, 60);
    });
  }, [currentInvoice]);

  const handleExportPdf = useCallback(async () => {
    setIsExportingPdf(true);
    try {
      const { exportInvoiceAreaToPdf } = await import('./utils/pdfExport');
      await exportInvoiceAreaToPdf(printAreaRef.current, currentInvoice);
      showToast('PDF A4 paysage (2 × A5) téléchargé.');
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast(
        'Erreur lors de la création du PDF. Utilisez Imprimer → Enregistrer en PDF.',
        'error'
      );
    } finally {
      setIsExportingPdf(false);
    }
  }, [currentInvoice, showToast]);

  const handleEditInvoice = useCallback((inv: InvoiceRecord) => {
    setCurrentInvoice({
      ...inv,
      items:
        inv.items && inv.items.length > 0
          ? inv.items.map((item) => ({ ...item }))
          : [{ description: '', qty: 1, price: 0 }],
    });
    setActiveTab('editor');
  }, []);

  const handleQuickPrint = useCallback(
    (inv: InvoiceRecord) => {
      handleEditInvoice(inv);
      setTimeout(() => handlePrint(), 180);
    },
    [handleEditInvoice, handlePrint]
  );

  const handleQuickPdf = useCallback(
    (inv: InvoiceRecord) => {
      handleEditInvoice(inv);
      setTimeout(() => handleExportPdf(), 220);
    },
    [handleEditInvoice, handleExportPdf]
  );

  const handleExportJson = useCallback(() => {
    const payload = {
      app: 'MCO GROUPE Facturation A4',
      exportedAt: new Date().toISOString(),
      companySettings: company,
      invoices,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MCO_GROUPE_Base_Factures_${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde JSON téléchargée.');
  }, [company, invoices, showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Connecté avec Google.');
    } catch {
      showToast('Connexion Google annulée ou bloquée.', 'error');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Déconnecté.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-100 text-zinc-900">
      {/* Top Bar Contract : 3 zones strictes (Marque — Navigation — Action principale) */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            {company.name || 'MCO GROUPE'}
          </button>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'editor'
                  ? 'border-zinc-900 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Éditeur
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('database')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'database'
                  ? 'border-zinc-900 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Base ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('company')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'company'
                  ? 'border-zinc-900 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Entreprise
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {activeTab === 'company' ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveCompanyAndReturn}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Sauvegarde...' : 'Enregistrer'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveCurrentInvoice}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Sauvegarde...'
                    : currentInvoice.id
                      ? 'Mettre à jour'
                      : 'Enregistrer'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Barre de compte Google */}
      <div className="no-print max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3">
        <div className="bg-white border border-zinc-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
          {authLoading ? (
            <span className="text-zinc-500">Vérification du compte...</span>
          ) : user ? (
            <>
              <div className="flex items-center gap-2 text-zinc-700 min-w-0">
                <span className="font-medium truncate">
                  {user.displayName || user.email}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-zinc-500 whitespace-nowrap">
                  {isSyncing ? 'Synchronisation...' : 'Synchronisé'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-zinc-600 hover:text-zinc-900 font-medium py-1.5 px-2.5 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-zinc-600 truncate">
                Sauvegarde locale · Synchronisez vos factures avec Google
              </span>
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Connexion Google</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Contenu principal */}
      <main className="print-reset flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 pb-20 md:pb-8">
        {activeTab === 'editor' && (
          <InvoiceEditor
            invoice={currentInvoice}
            company={company}
            savedClients={savedClients}
            isEditingExisting={Boolean(currentInvoice.id)}
            isExportingPdf={isExportingPdf}
            printAreaRef={printAreaRef}
            onUpdateField={handleUpdateInvoiceField}
            onAddItem={handleAddItem}
            onRemoveItem={handleRemoveItem}
            onUpdateItem={handleUpdateItem}
            onSelectSavedClient={handleSelectSavedClient}
            onNewInvoice={handleNewInvoice}
            onDuplicateAsNew={handleDuplicateAsNew}
            onOpenCompanySettings={() => setActiveTab('company')}
            onPrint={handlePrint}
            onExportPdf={handleExportPdf}
          />
        )}

        {activeTab === 'database' && (
          <Suspense
            fallback={
              <div className="bg-white rounded-xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
                Chargement de la base de données...
              </div>
            }
          >
            <DatabaseView
              invoices={invoices}
              onEditInvoice={handleEditInvoice}
              onQuickPrint={handleQuickPrint}
              onQuickPdf={handleQuickPdf}
              onDeleteInvoice={handleDeleteInvoice}
              onImportInvoices={handleImportInvoices}
              onGoToEditor={() => setActiveTab('editor')}
              onExportJson={handleExportJson}
              onToast={showToast}
            />
          </Suspense>
        )}

        {activeTab === 'company' && (
          <Suspense
            fallback={
              <div className="bg-white rounded-xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
                Chargement des paramètres...
              </div>
            }
          >
            <CompanySettingsView
              company={company}
              isSaving={isSaving}
              onUpdateField={handleUpdateCompanyField}
              onResetDefaults={handleResetCompanyDefaults}
              onSaveAndReturn={handleSaveCompanyAndReturn}
              onToast={showToast}
            />
          </Suspense>
        )}
      </main>

      {/* Navigation mobile fixe en bas (ergonomie pouce, <= 15% hauteur écran) */}
      <nav
        aria-label="Navigation mobile"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur border-t border-zinc-200 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'editor' ? 'text-zinc-950 font-semibold' : 'text-zinc-500'
          }`}
        >
          <FileEdit className="w-5 h-5" />
          <span>Éditeur</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('database')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'database'
              ? 'text-zinc-950 font-semibold'
              : 'text-zinc-500'
          }`}
        >
          <Database className="w-5 h-5" />
          <span>Base ({invoices.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('company')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'company'
              ? 'text-zinc-950 font-semibold'
              : 'text-zinc-500'
          }`}
        >
          <Building2 className="w-5 h-5" />
          <span>Entreprise</span>
        </button>
      </nav>

      {/* Notifications Toast */}
      <div className="no-print fixed bottom-16 md:bottom-5 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium ${
              t.type === 'error'
                ? 'bg-red-600 text-white'
                : 'bg-zinc-900 text-white'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BillingAppShell />
    </AuthProvider>
  );
}
