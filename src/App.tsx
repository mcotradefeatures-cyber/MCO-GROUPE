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
type AutoSaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'local';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error';
}

const AUTO_SAVE_DELAY_MS = 700;
const SHARED_REFRESH_INTERVAL_MS = 5000;

function BillingAppShell() {
  const {
    user,
    loading: authLoading,
    signInWithGoogle,
    signOutUser,
    getFreshToken,
  } = useAuth();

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
  const [autoSaveState, setAutoSaveState] = useState<AutoSaveState>('idle');
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const toastIdRef = useRef(1);

  // Refs for race-free serialized auto-save
  const currentInvoiceRef = useRef(currentInvoice);
  currentInvoiceRef.current = currentInvoice;
  const invoicesRef = useRef(invoices);
  invoicesRef.current = invoices;
  const companyRef = useRef(company);
  companyRef.current = company;

  const invoiceDirtyRef = useRef(false);
  const invoiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invoiceSaveInFlightRef = useRef(false);
  const invoicePendingResaveRef = useRef(false);
  const userStartedNewDraftRef = useRef(false);

  const companyDirtyRef = useRef(false);
  const companyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const companySaveInFlightRef = useRef(false);
  const companySavePromiseRef = useRef<Promise<boolean> | null>(null);
  const companyPendingResaveRef = useRef(false);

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

  const persistInvoiceNow = useCallback(
    async (explicitToast = false) => {
      if (invoiceTimerRef.current) {
        clearTimeout(invoiceTimerRef.current);
        invoiceTimerRef.current = null;
      }

      const snapshot = currentInvoiceRef.current;
      const validationErr = validateInvoiceForSave(snapshot);
      if (validationErr) {
        if (explicitToast) showToast(validationErr, 'error');
        return;
      }

      if (invoiceSaveInFlightRef.current) {
        invoicePendingResaveRef.current = true;
        return;
      }

      invoiceSaveInFlightRef.current = true;
      setAutoSaveState('saving');
      if (explicitToast) setIsSaving(true);

      try {
        const token = user ? await getFreshToken() : null;
        const isExistingDbRecord = Boolean(
          snapshot.id && /^\d+$/.test(snapshot.id)
        );

        const savedRecord = isExistingDbRecord
          ? await updateInvoiceApi(snapshot.id!, snapshot, token)
          : await createInvoiceApi(snapshot, token);

        setInvoices((prev) => {
          const withoutTempLocal =
            snapshot.id && snapshot.id.startsWith('local_')
              ? prev.filter((inv) => inv.id !== snapshot.id)
              : prev;
          const exists = withoutTempLocal.some(
            (inv) => inv.id === savedRecord.id
          );
          const next = exists
            ? withoutTempLocal.map((inv) =>
                inv.id === savedRecord.id ? savedRecord : inv
              )
            : [savedRecord, ...withoutTempLocal];
          invoicesRef.current = next;
          saveLocalInvoices(next);
          return next;
        });

        userStartedNewDraftRef.current = false;
        setCurrentInvoice((prev) => {
          const next = {
            ...prev,
            id: savedRecord.id,
            createdAt: savedRecord.createdAt,
            updatedAt: savedRecord.updatedAt,
          };
          currentInvoiceRef.current = next;
          return next;
        });

        if (!invoicePendingResaveRef.current) {
          invoiceDirtyRef.current = false;
        }
        setAutoSaveState('saved');
        if (explicitToast) {
          showToast(
            isExistingDbRecord
              ? `Facture ${savedRecord.number} mise à jour.`
              : `Facture ${savedRecord.number} enregistrée.`
          );
        }
      } catch (err) {
        // Fallback local save if server/database is temporarily unreachable
        const nowIso = new Date().toISOString();
        const localId =
          snapshot.id ||
          `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const localRecord: InvoiceRecord = {
          ...snapshot,
          id: localId,
          createdAt: snapshot.createdAt || nowIso,
          updatedAt: nowIso,
        };

        setInvoices((prev) => {
          const exists = prev.some((inv) => inv.id === localId);
          const next = exists
            ? prev.map((inv) => (inv.id === localId ? localRecord : inv))
            : [localRecord, ...prev];
          saveLocalInvoices(next);
          return next;
        });
        setCurrentInvoice((prev) => ({ ...prev, id: localId }));
        setAutoSaveState('local');

        if (explicitToast) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Enregistrement local effectué.';
          showToast(msg, 'error');
        }
      } finally {
        invoiceSaveInFlightRef.current = false;
        if (explicitToast) setIsSaving(false);

        if (invoicePendingResaveRef.current) {
          invoicePendingResaveRef.current = false;
          void persistInvoiceNow(false);
        }
      }
    },
    [user, getFreshToken, showToast]
  );

  const scheduleInvoiceAutoSave = useCallback(() => {
    invoiceDirtyRef.current = true;
    setAutoSaveState('pending');
    if (invoiceTimerRef.current) {
      clearTimeout(invoiceTimerRef.current);
    }
    invoiceTimerRef.current = setTimeout(() => {
      invoiceTimerRef.current = null;
      void persistInvoiceNow(false);
    }, AUTO_SAVE_DELAY_MS);
  }, [persistInvoiceNow]);

  const persistCompanyNow = useCallback(
    async (explicitToast = false): Promise<boolean> => {
      if (companyTimerRef.current) {
        clearTimeout(companyTimerRef.current);
        companyTimerRef.current = null;
      }

      const snapshot = companyRef.current;
      saveLocalCompanySettings(snapshot);

      if (companySaveInFlightRef.current && companySavePromiseRef.current) {
        if (!explicitToast) {
          companyPendingResaveRef.current = true;
          return companySavePromiseRef.current;
        }
        await companySavePromiseRef.current;
      }

      companySaveInFlightRef.current = true;
      setAutoSaveState('saving');
      if (explicitToast) setIsSaving(true);

      const runPromise = (async (): Promise<boolean> => {
        let didSave = false;
        try {
          const token = user ? await getFreshToken() : null;
          const saved = await saveCompanySettingsApi(companyRef.current, token);
          const merged = { ...DEFAULT_COMPANY_SETTINGS, ...saved };
          saveLocalCompanySettings(merged);

          if (!companyPendingResaveRef.current) {
            companyDirtyRef.current = false;
            companyRef.current = merged;
            setCompany(merged);
          }
          setAutoSaveState('saved');
          didSave = true;
          if (explicitToast) {
            showToast('Informations entreprise enregistrées.');
          }
        } catch (err) {
          setAutoSaveState('local');
          if (explicitToast) {
            const msg =
              err instanceof Error
                ? err.message
                : 'Impossible de sauvegarder les paramètres entreprise.';
            showToast(msg, 'error');
          }
        } finally {
          companySaveInFlightRef.current = false;
          companySavePromiseRef.current = null;
          if (explicitToast) setIsSaving(false);

          if (companyPendingResaveRef.current) {
            companyPendingResaveRef.current = false;
            void persistCompanyNow(false);
          }
        }
        return didSave;
      })();

      companySavePromiseRef.current = runPromise;
      return runPromise;
    },
    [user, getFreshToken, showToast]
  );

  const scheduleCompanyAutoSave = useCallback(() => {
    companyDirtyRef.current = true;
    setAutoSaveState('pending');
    if (companyTimerRef.current) {
      clearTimeout(companyTimerRef.current);
    }
    companyTimerRef.current = setTimeout(() => {
      companyTimerRef.current = null;
      void persistCompanyNow(false);
    }, AUTO_SAVE_DELAY_MS);
  }, [persistCompanyNow]);

  const loadSharedData = useCallback(
    async (isInitialLoad = false) => {
      if (
        !isInitialLoad &&
        (invoiceDirtyRef.current ||
          invoiceSaveInFlightRef.current ||
          companyDirtyRef.current ||
          companySaveInFlightRef.current)
      ) {
        return;
      }

      if (isInitialLoad) setIsSyncing(true);
      try {
        const token = user ? await getFreshToken() : null;
        let [remoteCompany, remoteInvoices] = await Promise.all([
          fetchCompanySettingsApi(token),
          fetchInvoicesApi(token),
        ]);

        // Seed fresh database from local settings only if server has no record yet
        if (!remoteCompany && isInitialLoad && !companyDirtyRef.current) {
          const localCompany = companyRef.current;
          const isCustomized =
            JSON.stringify(localCompany) !==
            JSON.stringify(DEFAULT_COMPANY_SETTINGS);
          if (isCustomized) {
            try {
              remoteCompany = await saveCompanySettingsApi(localCompany, token);
            } catch {
              // Ignore seed failure; will retry on next save
            }
          }
        }

        // Push any offline-created local_* invoices up to PostgreSQL on reconnect
        if (isInitialLoad) {
          const offlineInvoices = invoicesRef.current.filter(
            (inv) => typeof inv.id === 'string' && inv.id.startsWith('local_')
          );
          if (offlineInvoices.length > 0) {
            let uploadedAny = false;
            for (const localInv of offlineInvoices) {
              const alreadyOnServer = remoteInvoices.some(
                (r) =>
                  r.number === localInv.number &&
                  r.date === localInv.date &&
                  r.clientName === localInv.clientName
              );
              if (!alreadyOnServer) {
                try {
                  await createInvoiceApi(localInv, token);
                  uploadedAny = true;
                } catch {
                  // Ignore single upload failure
                }
              }
            }
            if (uploadedAny) {
              remoteInvoices = await fetchInvoicesApi(token);
            }
          }
        }

        const effectiveCompany = remoteCompany
          ? { ...DEFAULT_COMPANY_SETTINGS, ...remoteCompany }
          : { ...DEFAULT_COMPANY_SETTINGS };

        if (!companyDirtyRef.current) {
          setCompany((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(effectiveCompany)) {
              return prev;
            }
            companyRef.current = effectiveCompany;
            return effectiveCompany;
          });
          saveLocalCompanySettings(effectiveCompany);
        }

        setInvoices((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(remoteInvoices)) {
            return prev;
          }
          invoicesRef.current = remoteInvoices;
          return remoteInvoices;
        });
        saveLocalInvoices(remoteInvoices);

        setCurrentInvoice((prev) => {
          if (invoiceDirtyRef.current) return prev;

          if (prev.id && /^\d+$/.test(prev.id)) {
            const refreshed = remoteInvoices.find((inv) => inv.id === prev.id);
            if (refreshed) {
              if (JSON.stringify(refreshed) === JSON.stringify(prev)) {
                return prev;
              }
              currentInvoiceRef.current = refreshed;
              return refreshed;
            }
            // Deleted on another device: load latest shared invoice or fresh draft
            const fallback =
              remoteInvoices[0] ??
              createEmptyInvoice(remoteInvoices, effectiveCompany);
            currentInvoiceRef.current = fallback;
            return fallback;
          }

          if (!userStartedNewDraftRef.current && remoteInvoices.length > 0) {
            const latest = remoteInvoices[0];
            currentInvoiceRef.current = latest;
            return latest;
          }

          if (isInitialLoad) {
            const fresh = createEmptyInvoice(remoteInvoices, effectiveCompany);
            currentInvoiceRef.current = fresh;
            return fresh;
          }
          return prev;
        });

        setAutoSaveState((prev) => (prev === 'local' ? 'saved' : prev));
      } catch {
        // Keep local cache silently if server DB is unreachable
      } finally {
        if (isInitialLoad) setIsSyncing(false);
      }
    },
    [user, getFreshToken]
  );

  // Initial shared dataset load & cross-device synchronization
  useEffect(() => {
    void loadSharedData(true);

    const intervalId = setInterval(() => {
      void loadSharedData(false);
    }, SHARED_REFRESH_INTERVAL_MS);

    const handleSyncTrigger = () => {
      if (document.visibilityState === 'hidden') return;
      void loadSharedData(false);
    };
    const handleOnline = () => {
      if (invoiceDirtyRef.current && !invoiceSaveInFlightRef.current) {
        void persistInvoiceNow(false);
      }
      if (companyDirtyRef.current && !companySaveInFlightRef.current) {
        void persistCompanyNow(false);
      }
      void loadSharedData(false);
    };
    window.addEventListener('focus', handleSyncTrigger);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleSyncTrigger);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleSyncTrigger);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleSyncTrigger);
    };
  }, [loadSharedData, persistInvoiceNow, persistCompanyNow]);

  // Cleanup debounce timers on unmount
  useEffect(() => {
    return () => {
      if (invoiceTimerRef.current) clearTimeout(invoiceTimerRef.current);
      if (companyTimerRef.current) clearTimeout(companyTimerRef.current);
    };
  }, []);

  const savedClients = useMemo(
    () => extractSavedClients(invoices),
    [invoices]
  );

  const handleUpdateInvoiceField = useCallback(
    <K extends keyof InvoiceRecord>(field: K, value: InvoiceRecord[K]) => {
      setCurrentInvoice((prev) => {
        const next = { ...prev, [field]: value };
        currentInvoiceRef.current = next;
        return next;
      });
      scheduleInvoiceAutoSave();
    },
    [scheduleInvoiceAutoSave]
  );

  const handleAddItem = useCallback(() => {
    setCurrentInvoice((prev) => {
      const next = {
        ...prev,
        items: [...prev.items, { description: '', qty: 1, price: 0 }],
      };
      currentInvoiceRef.current = next;
      return next;
    });
    scheduleInvoiceAutoSave();
  }, [scheduleInvoiceAutoSave]);

  const handleRemoveItem = useCallback(
    (index: number) => {
      setCurrentInvoice((prev) => {
        const next =
          prev.items.length <= 1
            ? { ...prev, items: [{ description: '', qty: 1, price: 0 }] }
            : {
                ...prev,
                items: prev.items.filter((_, idx) => idx !== index),
              };
        currentInvoiceRef.current = next;
        return next;
      });
      scheduleInvoiceAutoSave();
    },
    [scheduleInvoiceAutoSave]
  );

  const handleUpdateItem = useCallback(
    (
      index: number,
      field: 'description' | 'qty' | 'price',
      value: string | number
    ) => {
      setCurrentInvoice((prev) => {
        const next = {
          ...prev,
          items: prev.items.map((item, idx) =>
            idx === index ? { ...item, [field]: value } : item
          ),
        };
        currentInvoiceRef.current = next;
        return next;
      });
      scheduleInvoiceAutoSave();
    },
    [scheduleInvoiceAutoSave]
  );

  const handleSelectSavedClient = useCallback(
    (clientKey: string) => {
      const client = savedClients.find((c) => c.key === clientKey);
      if (!client) return;
      setCurrentInvoice((prev) => {
        const next = {
          ...prev,
          clientName: client.name,
          clientPhone: client.phone,
          clientEmail: client.email,
          clientAddress: client.address,
        };
        currentInvoiceRef.current = next;
        return next;
      });
      scheduleInvoiceAutoSave();
      showToast(`Coordonnées de "${client.name}" chargées.`);
    },
    [savedClients, scheduleInvoiceAutoSave, showToast]
  );

  const handleNewInvoice = useCallback(() => {
    if (invoiceTimerRef.current) {
      clearTimeout(invoiceTimerRef.current);
      invoiceTimerRef.current = null;
    }
    invoiceDirtyRef.current = false;
    userStartedNewDraftRef.current = true;
    setAutoSaveState('idle');
    const empty = createEmptyInvoice(invoicesRef.current, companyRef.current);
    currentInvoiceRef.current = empty;
    setCurrentInvoice(empty);
  }, []);

  const handleDuplicateAsNew = useCallback(() => {
    userStartedNewDraftRef.current = false;
    setCurrentInvoice((prev) => {
      const next = {
        ...prev,
        id: null,
        number: generateNextInvoiceNumber(
          invoicesRef.current,
          companyRef.current.invoicePrefix
        ),
        date: getTodayISO(),
      };
      currentInvoiceRef.current = next;
      return next;
    });
    scheduleInvoiceAutoSave();
    showToast('Facture dupliquée.');
  }, [scheduleInvoiceAutoSave, showToast]);

  const handleSaveCurrentInvoice = useCallback(async () => {
    await persistInvoiceNow(true);
  }, [persistInvoiceNow]);

  const handleUpdateCompanyField = useCallback(
    <K extends keyof CompanySettings>(field: K, value: CompanySettings[K]) => {
      setCompany((prev) => {
        const next = { ...prev, [field]: value };
        companyRef.current = next;
        saveLocalCompanySettings(next);
        return next;
      });
      scheduleCompanyAutoSave();
    },
    [scheduleCompanyAutoSave]
  );

  const handleResetCompanyDefaults = useCallback(() => {
    const defaults = { ...DEFAULT_COMPANY_SETTINGS };
    companyRef.current = defaults;
    setCompany(defaults);
    saveLocalCompanySettings(defaults);
    scheduleCompanyAutoSave();
    showToast('Informations MCO GROUPE réinitialisées.');
  }, [scheduleCompanyAutoSave, showToast]);

  const handleSaveCompanyAndReturn = useCallback(async () => {
    const saved = await persistCompanyNow(true);
    if (saved) {
      setActiveTab('editor');
    }
  }, [persistCompanyNow]);

  const handleDeleteInvoice = useCallback(
    async (id: string) => {
      try {
        const token = user ? await getFreshToken() : null;
        if (/^\d+$/.test(id)) {
          await deleteInvoiceApi(id, token);
        }
        const nextList = invoicesRef.current.filter((inv) => inv.id !== id);
        invoicesRef.current = nextList;
        setInvoices(nextList);
        saveLocalInvoices(nextList);
        if (currentInvoiceRef.current.id === id) {
          invoiceDirtyRef.current = false;
          userStartedNewDraftRef.current = false;
          const fallback =
            nextList[0] ?? createEmptyInvoice(nextList, companyRef.current);
          currentInvoiceRef.current = fallback;
          setCurrentInvoice(fallback);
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
    [user, getFreshToken, showToast]
  );

  const handleImportInvoices = useCallback(
    async (imported: InvoiceRecord[]) => {
      if (imported.length === 0) {
        showToast('Aucune facture valide trouvée.', 'error');
        return;
      }
      try {
        const token = user ? await getFreshToken() : null;
        const created = await importInvoicesApi(imported, token);
        const nextList = [...created, ...invoicesRef.current];
        invoicesRef.current = nextList;
        setInvoices(nextList);
        saveLocalInvoices(nextList);
        showToast(`${created.length} facture(s) importée(s).`);
      } catch {
        const normalized = imported.map((inv, idx) => ({
          ...inv,
          id: `local_${Date.now()}_${idx}`,
        }));
        const nextList = [...normalized, ...invoicesRef.current];
        invoicesRef.current = nextList;
        setInvoices(nextList);
        saveLocalInvoices(nextList);
        showToast(`${normalized.length} facture(s) importée(s) localement.`);
      }
    },
    [user, getFreshToken, showToast]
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
    if (invoiceTimerRef.current) {
      clearTimeout(invoiceTimerRef.current);
      invoiceTimerRef.current = null;
    }
    invoiceDirtyRef.current = false;
    userStartedNewDraftRef.current = false;
    setAutoSaveState('idle');
    const cloned = {
      ...inv,
      items:
        inv.items && inv.items.length > 0
          ? inv.items.map((item) => ({ ...item }))
          : [{ description: '', qty: 1, price: 0 }],
    };
    currentInvoiceRef.current = cloned;
    setCurrentInvoice(cloned);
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

  const autoSaveText =
    autoSaveState === 'saving'
      ? 'Enregistrement...'
      : autoSaveState === 'pending'
        ? 'Modification en cours...'
        : autoSaveState === 'saved'
          ? 'Enregistré automatiquement'
          : autoSaveState === 'local'
            ? 'Sauvegarde locale'
            : isSyncing
              ? 'Chargement partagé...'
              : 'Base partagée · Enregistrement automatique';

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

      {/* Barre d'état partagé & compte optionnel */}
      <div className="no-print max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3">
        <div className="bg-white border border-zinc-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-zinc-600 min-w-0">
            <span className="font-medium text-zinc-800 truncate">
              {autoSaveText}
            </span>
            {user && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate hidden sm:inline">
                  {user.displayName || user.email}
                </span>
              </>
            )}
          </div>

          {!authLoading &&
            (user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-zinc-600 hover:text-zinc-900 font-medium py-1.5 px-2.5 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Connexion Google</span>
              </button>
            ))}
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

      {/* Navigation mobile fixe en bas */}
      <nav
        aria-label="Navigation mobile"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur border-t border-zinc-200 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'editor'
              ? 'text-zinc-950 font-semibold'
              : 'text-zinc-500'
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
