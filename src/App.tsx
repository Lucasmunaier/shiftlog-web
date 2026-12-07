import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Building2,
  CalendarDays,
  FileBarChart2,
  LogOut,
  Menu,
  Moon,
  Plus,
  ScanText,
  Sun,
  UserCog,
  X,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  createLocation,
  createShift,
  createShiftsBatch,
  deleteLocation,
  deleteShift,
  ensureUserProfile,
  subscribeLocations,
  subscribeShifts,
  toggleShiftPayment,
  updateLocation,
  updateShiftDetails,
  updateUserProfile,
} from './lib/shiftService';
import { getTodayIso } from './lib/dateUtils';
import {
  AppTab,
  Location,
  LocationInput,
  Shift,
  ShiftInput,
  UserProfile,
} from './types/shiftlog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { CalendarWorkspace } from './components/CalendarWorkspace';
import { OcrScannerView } from './components/OcrScannerView';
import { ReportsView } from './components/ReportsView';
import { LocationsView } from './components/LocationsView';
import { ShiftModal } from './components/ShiftModal';
import { ProfileModal } from './components/ProfileModal';

function ShiftLogApp() {
  const now = new Date();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('shiftlog_theme') === 'dark';
  });

  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalDate, setShiftModalDate] = useState<string>(getTodayIso());
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  if (runtimeError) {
    throw runtimeError;
  }

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('shiftlog_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('shiftlog_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const profile = await ensureUserProfile(firebaseUser);
          setUserProfile(profile);
        } catch (err) {
          setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        }
      } else {
        setUserProfile(null);
        setShifts([]);
        setLocations([]);
        setIsDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;
    setIsDataLoading(true);

    const unsubLocs = subscribeLocations(
      uid,
      (list) => setLocations(list),
      (err) => setRuntimeError(err)
    );

    const unsubShifts = subscribeShifts(
      uid,
      (list) => {
        setShifts(list);
        setIsDataLoading(false);
      },
      (err) => {
        setIsDataLoading(false);
        setRuntimeError(err);
      }
    );

    return () => {
      unsubLocs();
      unsubShifts();
    };
  }, [authReady, uid]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login com o Google.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveShift = async (input: ShiftInput, existingId?: string) => {
    if (!uid) return;
    if (existingId) {
      await updateShiftDetails(existingId, input);
      showToast('Plantão atualizado com sucesso.');
    } else {
      await createShift(uid, input);
      showToast('Plantão adicionado ao calendário.');
    }
  };

  const handleDeleteShift = async (id: string) => {
    await deleteShift(id);
    showToast('Plantão excluído.');
  };

  const handleQuickTogglePayment = async (shift: Shift) => {
    const nextStatus = shift.paymentStatus === 'pago' ? 'pendente' : 'pago';
    const nextPaidAt = nextStatus === 'pago' ? getTodayIso() : '';
    await toggleShiftPayment(shift.id, nextStatus, nextPaidAt);
    showToast(
      nextStatus === 'pago' ? 'Plantão marcado como pago.' : 'Status alterado para pendente.'
    );
  };

  const handleImportOcrShifts = async (inputs: ShiftInput[]): Promise<number> => {
    if (!uid) return 0;
    const count = await createShiftsBatch(uid, inputs);
    showToast(`${count} plantões importados para o calendário.`);
    return count;
  };

  const handleCreateLocation = async (input: LocationInput) => {
    if (!uid) return;
    await createLocation(uid, input);
    showToast('Local cadastrado com sucesso.');
  };

  const handleUpdateLocation = async (id: string, input: LocationInput) => {
    await updateLocation(id, input);
    showToast('Local atualizado.');
  };

  const handleDeleteLocation = async (id: string) => {
    await deleteLocation(id);
    showToast('Local removido.');
  };

  const handleSaveProfile = async (
    updates: Pick<UserProfile, 'displayName' | 'specialty' | 'registryCode' | 'photoURL'>
  ) => {
    if (!uid) return;
    await updateUserProfile(uid, updates);
    setUserProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    showToast('Perfil profissional atualizado.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Carregando ShiftLog Web...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        isSigningIn={isSigningIn}
        authError={authError}
      />
    );
  }

  const navItems: Array<{ key: AppTab; label: string; icon: typeof CalendarDays }> = [
    { key: 'calendar', label: 'Calendário', icon: CalendarDays },
    { key: 'ocr', label: 'OCR de Escala', icon: ScanText },
    { key: 'reports', label: 'Relatórios PDF/CSV', icon: FileBarChart2 },
    { key: 'locations', label: 'Locais e Valores', icon: Building2 },
  ];

  const activeTabLabel = navItems.find((i) => i.key === activeTab)?.label ?? 'ShiftLog Web';
  const defaultMonthStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[260px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-150 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              ShiftLog Web
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Fechar menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-4 space-y-1" aria-label="Navegação principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={userProfile?.displayName || user.displayName || 'Usuário'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                {(userProfile?.displayName || user.displayName || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {userProfile?.displayName || user.displayName || 'Profissional'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {userProfile?.registryCode || user.email}
              </p>
            </div>
            <UserCog className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {activeTabLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingShift(null);
                setShiftModalDate(getTodayIso());
                setShiftModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo Plantão
            </button>
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {toastMessage && (
            <div
              role="status"
              className="mb-4 px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-xs font-medium text-emerald-800 dark:text-emerald-300"
            >
              {toastMessage}
            </div>
          )}

          {activeTab === 'calendar' && (
            <CalendarWorkspace
              shifts={shifts}
              locations={locations}
              isLoading={isDataLoading}
              currentYear={currentYear}
              currentMonth={currentMonth}
              onChangeMonth={(y, m) => {
                setCurrentYear(y);
                setCurrentMonth(m);
              }}
              onAddShiftForDate={(isoDate) => {
                setEditingShift(null);
                setShiftModalDate(isoDate);
                setShiftModalOpen(true);
              }}
              onEditShift={(shift) => {
                setEditingShift(shift);
                setShiftModalDate(shift.date);
                setShiftModalOpen(true);
              }}
              onQuickTogglePayment={handleQuickTogglePayment}
              onNavigateToOcr={() => setActiveTab('ocr')}
            />
          )}

          {activeTab === 'ocr' && (
            <OcrScannerView
              locations={locations}
              defaultMonth={defaultMonthStr}
              onImportShifts={handleImportOcrShifts}
              onNavigateToCalendar={() => setActiveTab('calendar')}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              shifts={shifts}
              locations={locations}
              userProfile={userProfile}
            />
          )}

          {activeTab === 'locations' && (
            <LocationsView
              locations={locations}
              onCreateLocation={handleCreateLocation}
              onUpdateLocation={handleUpdateLocation}
              onDeleteLocation={handleDeleteLocation}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <ShiftModal
        isOpen={shiftModalOpen}
        initialDate={shiftModalDate}
        editingShift={editingShift}
        locations={locations}
        onClose={() => {
          setShiftModalOpen(false);
          setEditingShift(null);
        }}
        onSave={handleSaveShift}
        onDelete={handleDeleteShift}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        profile={userProfile}
        onClose={() => setProfileModalOpen(false)}
        onSave={handleSaveProfile}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ShiftLogApp />
    </ErrorBoundary>
  );
}
