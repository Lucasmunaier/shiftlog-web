import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Briefcase,
  CalendarDays,
  ChevronDown,
  Clock,
  FileBarChart2,
  LogOut,
  MoreVertical,
  Plus,
  ScanText,
  Settings,
  WifiOff,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  createJob,
  createShift,
  createShiftsBatch,
  deleteJob,
  deleteShift,
  ensureUserProfile,
  subscribeJobs,
  subscribeShifts,
  subscribeUserProfile,
  updateActiveClockState,
  updateJob,
  updateShift,
  updateUserPreferences,
} from './lib/shiftService';
import { getFirstName, getTodayIso, MONTH_NAMES_LOWER_PT } from './lib/dateUtils';
import { exportShiftsToPDF } from './lib/exportReports';
import { getTranslations } from './lib/i18n';
import {
  AppTab,
  CurrencyCode,
  Job,
  JobInput,
  LanguageCode,
  Shift,
  ShiftInput,
  ThemeMode,
  UserProfile,
} from './types/shiftlog';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CalendarView } from './components/CalendarView';
import { ClockView } from './components/ClockView';
import { JobsView } from './components/JobsView';
import { ReportView } from './components/ReportView';
import { SettingsView } from './components/SettingsView';
import { ShiftModal } from './components/ShiftModal';
import { OcrScannerModal } from './components/OcrScannerModal';

function ShiftLogApp() {
  const now = new Date();
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [selectedJobFilter, setSelectedJobFilter] = useState<string>('all');
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  const [jobs, setJobs] = useState<Job[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const [jobMenuOpen, setJobMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openCreateJobSignal, setOpenCreateJobSignal] = useState(0);

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalDate, setShiftModalDate] = useState<string>(getTodayIso());
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const jobMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  if (runtimeError) {
    throw runtimeError;
  }

  useEffect(() => {
    testConnection();
  }, []);

  // Close dropdown menus when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (jobMenuRef.current && !jobMenuRef.current.contains(e.target as Node)) {
        setJobMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Theme sync (default dark)
  useEffect(() => {
    const theme: ThemeMode = userProfile?.theme ?? 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [userProfile?.theme]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const ensured = await ensureUserProfile(firebaseUser);
          setUserProfile(ensured);
        } catch (err) {
          setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        }
      } else {
        setUserProfile(null);
        setJobs([]);
        setShifts([]);
        setIsDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  // Firestore real-time subscriptions
  useEffect(() => {
    if (!authReady || !uid) return;
    setIsDataLoading(true);

    const unsubProfile = subscribeUserProfile(
      uid,
      (profile) => {
        if (profile) setUserProfile(profile);
      },
      (err) => setRuntimeError(err)
    );

    const unsubJobs = subscribeJobs(
      uid,
      (list) => setJobs(list),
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
      unsubProfile();
      unsubJobs();
      unsubShifts();
    };
  }, [authReady, uid]);

  // Keep selectedJobFilter valid when jobs change
  useEffect(() => {
    if (selectedJobFilter !== 'all' && !jobs.some((j) => j.id === selectedJobFilter)) {
      setSelectedJobFilter('all');
    }
  }, [jobs, selectedJobFilter]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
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
    setMoreMenuOpen(false);
    await signOut(auth);
  };

  const handleCompleteOnboarding = async (data: {
    workerName: string;
    currency: CurrencyCode;
    firstJob?: JobInput;
  }) => {
    if (!uid) return;
    if (data.firstJob) {
      const createdId = await createJob(uid, data.firstJob);
      setSelectedJobFilter(createdId);
    }
    await updateUserPreferences(uid, {
      workerName: data.workerName,
      currency: data.currency,
      onboardingCompleted: true,
    });
    showToast('Configuração concluída! Bem-vindo ao ShiftLog.');
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const filteredShifts = useMemo(() => {
    if (selectedJobFilter === 'all') return shifts;
    return shifts.filter((s) => s.jobId === selectedJobFilter);
  }, [shifts, selectedJobFilter]);

  const activeFilterJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobFilter) ?? null,
    [jobs, selectedJobFilter]
  );

  const handleSaveShift = async (input: ShiftInput, existingId?: string) => {
    if (!uid) return;
    if (existingId) {
      await updateShift(existingId, input);
      showToast('Turno atualizado.');
    } else {
      await createShift(uid, input);
      showToast('Turno adicionado.');
    }
  };

  const handleDeleteShift = async (id: string) => {
    await deleteShift(id);
    showToast('Turno excluído.');
  };

  const handleImportOcrShifts = async (inputs: ShiftInput[]): Promise<number> => {
    if (!uid) return 0;
    const count = await createShiftsBatch(uid, inputs);
    if (inputs.length > 0) {
      const firstDate = inputs[0].date;
      if (/^\d{4}-\d{2}-\d{2}$/.test(firstDate)) {
        const [yStr, mStr] = firstDate.split('-');
        const targetYear = Number(yStr);
        const targetMonth = Number(mStr) - 1;
        if (Number.isFinite(targetYear) && targetMonth >= 0 && targetMonth <= 11) {
          setCurrentYear(targetYear);
          setCurrentMonth(targetMonth);
        }
      }
      const importedJobId = inputs[0].jobId;
      if (selectedJobFilter !== 'all' && importedJobId !== selectedJobFilter) {
        setSelectedJobFilter(importedJobId || 'all');
      }
    }
    showToast(`${count} turno(s) importado(s) da escala.`);
    setActiveTab('calendar');
    return count;
  };

  const handleQuickExportPdf = () => {
    setMoreMenuOpen(false);
    const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const monthShifts = filteredShifts.filter((s) => s.date.startsWith(monthKey));
    const periodLabel = `${MONTH_NAMES_LOWER_PT[currentMonth]} de ${currentYear}`;
    const currentLanguage: LanguageCode =
      userProfile?.language ||
      (typeof window !== 'undefined'
        ? (localStorage.getItem('shiftlog_lang') as LanguageCode)
        : 'pt') ||
      'pt';
    exportShiftsToPDF(monthShifts, {
      workerName: userProfile?.workerName || user?.displayName || 'Trabalhador',
      periodLabel,
      currency: userProfile?.currency ?? 'EUR',
      filename: `shiftlog-${monthKey}.pdf`,
      lang: currentLanguage,
    });
    showToast('PDF exportado.');
  };

  if (!authReady || (user && !userProfile)) {
    return (
      <div className="min-h-screen bg-[#0B0E13] text-[#F3F4F6] flex items-center justify-center">
        <div className="text-sm font-medium text-[#9CA3AF]">Carregando ShiftLog...</div>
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

  if (userProfile && !userProfile.onboardingCompleted) {
    return (
      <OnboardingScreen
        defaultName={
          userProfile.workerName ||
          getFirstName(userProfile.displayName || user.displayName || '')
        }
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  const profile = userProfile!;
  const currency = profile.currency || 'EUR';
  const currentLanguage: LanguageCode =
    profile.language ||
    (typeof window !== 'undefined'
      ? (localStorage.getItem('shiftlog_lang') as LanguageCode)
      : 'pt') ||
    'pt';
  const t = getTranslations(currentLanguage);
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  const navItems: Array<{ key: AppTab; label: string; icon: typeof Clock }> = [
    { key: 'clock', label: t.tabs.clock, icon: Clock },
    { key: 'jobs', label: t.tabs.jobs, icon: Briefcase },
    { key: 'calendar', label: t.tabs.calendar, icon: CalendarDays },
    { key: 'report', label: t.tabs.report, icon: FileBarChart2 },
    { key: 'settings', label: t.tabs.settings, icon: Settings },
  ];

  const badgeInitials = activeFilterJob?.initials ?? 'TD';
  const badgeColor = activeFilterJob?.color ?? '#2979FF';
  const badgeTitle = activeFilterJob?.name ?? t.topBar.allJobs;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] flex">
      {/* Desktop Navigation Rail (>= 640px) */}
      <aside className="hidden sm:flex sticky top-0 h-screen w-20 lg:w-56 shrink-0 flex-col justify-between bg-white dark:bg-[#141922] border-r border-slate-200 dark:border-[#1F2733] p-3">
        <div className="space-y-6">
          <div className="flex items-center justify-center lg:justify-start gap-2.5 px-2 pt-2">
            <div className="w-9 h-9 rounded-xl bg-[#132D5E] border border-[#2979FF]/40 flex items-center justify-center shrink-0">
              <img src="/icon.svg" alt="ShiftLog" className="w-6 h-6" />
            </div>
            <span className="hidden lg:inline text-base font-bold tracking-tight text-slate-900 dark:text-[#F3F4F6]">
              ShiftLog
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Navegação principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full min-h-[44px] flex items-center justify-center lg:justify-start gap-3 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#132D5E] text-[#60A5FA]'
                      : 'text-slate-500 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#1C222D] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block px-2 pb-2">
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TopBar (HoursLog Style) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0B0E13]/95 backdrop-blur-xs border-b border-slate-200 dark:border-[#1F2733] px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Job Badge + Dropdown */}
          <div className="relative" ref={jobMenuRef}>
            <button
              type="button"
              onClick={() => setJobMenuOpen((o) => !o)}
              className="flex items-center gap-2.5 min-h-[42px] px-2.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#141922] transition-colors cursor-pointer"
            >
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                style={{ backgroundColor: badgeColor }}
              >
                {badgeInitials}
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6] truncate max-w-[140px] sm:max-w-[220px]">
                {badgeTitle}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-500 dark:text-[#9CA3AF] shrink-0" />
            </button>

            {jobMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-64 rounded-2xl bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] shadow-2xl p-1.5 z-50 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedJobFilter('all');
                    setJobMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    selectedJobFilter === 'all'
                      ? 'bg-[#132D5E] text-[#60A5FA]'
                      : 'text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-100 dark:hover:bg-[#1C222D]'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-[#2979FF] text-white text-[10px] font-bold flex items-center justify-center">
                    TD
                  </span>
                  <span>{t.topBar.allJobs}</span>
                </button>

                {jobs.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => {
                      setSelectedJobFilter(j.id);
                      setJobMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      selectedJobFilter === j.id
                        ? 'bg-[#132D5E] text-[#60A5FA]'
                        : 'text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-100 dark:hover:bg-[#1C222D]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: j.color }}
                    >
                      {j.initials}
                    </span>
                    <span className="truncate">{j.name}</span>
                  </button>
                ))}

                <div className="pt-1 border-t border-slate-100 dark:border-[#1F2733]">
                  <button
                    type="button"
                    onClick={() => {
                      setJobMenuOpen(false);
                      setActiveTab('jobs');
                      setOpenCreateJobSignal((n) => n + 1);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#60A5FA] hover:bg-[#132D5E]/40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {t.topBar.addNewJob}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: OCR Scanner Icon + PWA Install + ⋮ Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="sm:hidden">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={() => setOcrModalOpen(true)}
              title={t.topBar.scanRoster}
              aria-label={t.topBar.scanRoster}
              className="min-h-[40px] px-3 rounded-xl bg-[#132D5E] border border-[#2979FF]/40 text-[#60A5FA] hover:bg-[#2979FF] hover:text-white inline-flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer"
            >
              <ScanText className="w-4 h-4" />
              <span className="hidden xs:inline">OCR</span>
            </button>

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreMenuOpen((o) => !o)}
                aria-label="Mais opções"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#141922] cursor-pointer"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-[#1F2733]">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF]">
                      {t.topBar.rosterName}
                    </p>
                    <p className="text-xs font-bold text-[#60A5FA] truncate mt-0.5">
                      {profile.workerName || 'Não configurado'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleQuickExportPdf}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
                  >
                    <FileBarChart2 className="w-4 h-4 text-[#34D399]" />
                    {t.topBar.exportPdf}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setActiveTab('settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#9CA3AF]" />
                    {t.tabs.settings}
                  </button>

                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#F87171] hover:bg-[#3B181C] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {t.topBar.logout}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-4xl mx-auto p-4 sm:p-6">
          {!isOnline && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-[#3B2A0C] border border-[#FBBF24]/40 text-xs text-[#FBBF24] flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Modo offline — turnos salvos localmente serão sincronizados ao reconectar.</span>
            </div>
          )}

          {toastMessage && (
            <div
              role="status"
              className="mb-4 px-4 py-2.5 rounded-xl bg-[#0F3529] border border-[#34D399]/40 text-xs font-semibold text-[#34D399]"
            >
              {toastMessage}
            </div>
          )}

          {isDataLoading && shifts.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-[#9CA3AF]">
              Sincronizando turnos...
            </div>
          ) : (
            <>
              {activeTab === 'calendar' && (
                <CalendarView
                  year={currentYear}
                  monthIndex={currentMonth}
                  shifts={filteredShifts}
                  currency={currency}
                  lang={currentLanguage}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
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
                />
              )}

              {activeTab === 'clock' && (
                <ClockView
                  profile={profile}
                  jobs={jobs}
                  shifts={filteredShifts}
                  currency={currency}
                  onUpdateClockState={async (state) => {
                    await updateActiveClockState(uid!, state);
                  }}
                  onSaveShift={async (input) => {
                    await createShift(uid!, input);
                    showToast('Turno do ponto salvo com sucesso.');
                  }}
                  onDeleteShift={handleDeleteShift}
                  onOpenOcr={() => setOcrModalOpen(true)}
                  onEditShift={(shift) => {
                    setEditingShift(shift);
                    setShiftModalDate(shift.date);
                    setShiftModalOpen(true);
                  }}
                />
              )}

              {activeTab === 'jobs' && (
                <JobsView
                  jobs={jobs}
                  shifts={shifts}
                  currency={currency}
                  openCreateSignal={openCreateJobSignal}
                  onCreateJob={async (input) => {
                    const id = await createJob(uid!, input);
                    showToast('Local cadastrado.');
                    return id;
                  }}
                  onUpdateJob={async (id, input) => {
                    await updateJob(id, input);
                    showToast('Local atualizado.');
                  }}
                  onDeleteJob={async (id) => {
                    await deleteJob(id);
                    showToast('Local removido.');
                  }}
                />
              )}

              {activeTab === 'report' && (
                <ReportView
                  year={currentYear}
                  monthIndex={currentMonth}
                  shifts={filteredShifts}
                  workerName={profile.workerName || profile.displayName}
                  currency={currency}
                  lang={currentLanguage}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  profile={profile}
                  onUpdatePreferences={async (updates) => {
                    await updateUserPreferences(uid!, updates);
                    showToast('Preferências atualizadas.');
                  }}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation (< 640px) */}
      <nav
        aria-label="Navegação inferior"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#141922]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1F2733] pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-[#2979FF]'
                    : 'text-slate-500 dark:text-[#9CA3AF]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <ShiftModal
        isOpen={shiftModalOpen}
        initialDate={shiftModalDate}
        defaultJobId={selectedJobFilter !== 'all' ? selectedJobFilter : undefined}
        editingShift={editingShift}
        jobs={jobs}
        currency={currency}
        onClose={() => {
          setShiftModalOpen(false);
          setEditingShift(null);
        }}
        onSave={handleSaveShift}
        onDelete={handleDeleteShift}
      />

      <OcrScannerModal
        isOpen={ocrModalOpen}
        workerName={profile.workerName}
        jobs={jobs}
        existingShifts={shifts}
        defaultJobId={selectedJobFilter !== 'all' ? selectedJobFilter : jobs[0]?.id}
        referenceMonth={monthKey}
        currency={currency}
        onClose={() => setOcrModalOpen(false)}
        onImportShifts={handleImportOcrShifts}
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
