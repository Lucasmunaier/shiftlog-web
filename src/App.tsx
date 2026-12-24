import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Briefcase,
  CalendarDays,
  ChevronDown,
  Clock,
  FileBarChart2,
  Home,
  Plus,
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
import { getFirstName, getTodayIso } from './lib/dateUtils';
import { getTranslations } from './lib/i18n';
import { settingsFromProfile } from './lib/irishDeductions';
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
import { HomeView } from './components/HomeView';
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

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedJobFilter, setSelectedJobFilter] = useState<string>('all');
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  const [jobs, setJobs] = useState<Job[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const [jobMenuOpen, setJobMenuOpen] = useState(false);
  const [openCreateJobSignal, setOpenCreateJobSignal] = useState(0);

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalDate, setShiftModalDate] = useState<string>(getTodayIso());
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const jobMenuRef = useRef<HTMLDivElement | null>(null);

  if (runtimeError) {
    throw runtimeError;
  }

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (jobMenuRef.current && !jobMenuRef.current.contains(e.target as Node)) {
        setJobMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Theme sync (default calm light theme)
  useEffect(() => {
    const theme: ThemeMode = userProfile?.theme ?? 'light';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#020617' : '#f8fafc');
    }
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

  useEffect(() => {
    if (selectedJobFilter !== 'all' && !jobs.some((j) => j.id === selectedJobFilter)) {
      setSelectedJobFilter('all');
    }
  }, [jobs, selectedJobFilter]);

  const [hasSyncedLatestMonth, setHasSyncedLatestMonth] = useState(false);

  useEffect(() => {
    if (!hasSyncedLatestMonth && shifts.length > 0) {
      const latestDate = shifts[0].date;
      if (/^\d{4}-\d{2}-\d{2}$/.test(latestDate)) {
        const [y, m] = latestDate.split('-').map(Number);
        if (y && m) {
          setCurrentYear(y);
          setCurrentMonth(m - 1);
          setHasSyncedLatestMonth(true);
        }
      }
    }
  }, [shifts, hasSyncedLatestMonth]);

  const handleSelectYearMonth = (y: number, m: number) => {
    setCurrentYear(y);
    setCurrentMonth(m);
  };

  const currentLanguage: LanguageCode =
    userProfile?.language ||
    (typeof window !== 'undefined'
      ? ((localStorage.getItem('shiftlog_lang') as LanguageCode) || 'pt')
      : 'pt');
  const t = getTranslations(currentLanguage);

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
      setAuthError(err instanceof Error ? err.message : t.toasts.signInError);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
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
    showToast(t.toasts.onboardingDone);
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
      showToast(t.toasts.shiftUpdated);
    } else {
      await createShift(uid, input);
      showToast(t.toasts.shiftCreated);
    }
  };

  const handleDeleteShift = async (id: string) => {
    await deleteShift(id);
    showToast(t.toasts.shiftDeleted);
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
    showToast(t.toasts.ocrImported.replace('{count}', String(count)));
    setActiveTab('calendar');
    return count;
  };

  if (!authReady || (user && !userProfile)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 flex items-center justify-center">
        <div className="text-sm font-medium">{t.common.loading}</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        isSigningIn={isSigningIn}
        authError={authError}
        lang={currentLanguage}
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
        lang={currentLanguage}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  const profile = userProfile!;
  const currency = profile.currency || 'EUR';
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  // Exactly 5 calm main navigation items; Settings lives in top bar gear icon
  const navItems: Array<{ key: AppTab; label: string; icon: typeof Home }> = [
    { key: 'home', label: t.tabs.home, icon: Home },
    { key: 'calendar', label: t.tabs.calendar, icon: CalendarDays },
    { key: 'clock', label: t.tabs.clock, icon: Clock },
    { key: 'report', label: t.tabs.report, icon: FileBarChart2 },
    { key: 'jobs', label: t.tabs.jobs, icon: Briefcase },
  ];

  const badgeInitials = activeFilterJob?.initials ?? (currentLanguage === 'en' ? 'ALL' : 'TD');
  const badgeColor = activeFilterJob?.color ?? '#0369a1';
  const badgeTitle = activeFilterJob?.name ?? t.topBar.allJobs;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (>= 640px) */}
      <aside className="hidden sm:flex sticky top-0 h-screen w-20 lg:w-60 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-3 py-5">
        <div className="flex items-center justify-center lg:justify-start gap-2.5 px-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
            <img src="/icon.svg" alt="ShiftLog" className="w-5 h-5" />
          </div>
          <span className="hidden lg:inline text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            ShiftLog
          </span>
        </div>

        <nav className="space-y-1 flex-1" aria-label={t.common.primaryNavLabel}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full min-h-[44px] flex items-center justify-center lg:justify-start gap-3 px-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar: Job Filter (left) + Single Settings Gear (right) */}
        <header className="sticky top-0 z-30 h-16 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Job Filter Dropdown */}
          <div className="relative" ref={jobMenuRef}>
            <button
              type="button"
              onClick={() => setJobMenuOpen((o) => !o)}
              className="flex items-center gap-2.5 min-h-[44px] px-2.5 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ backgroundColor: badgeColor }}
              >
                {badgeInitials}
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[160px] sm:max-w-[260px]">
                {badgeTitle}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            </button>

            {jobMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-1.5 z-50 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedJobFilter('all');
                    setJobMenuOpen(false);
                  }}
                  className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                    selectedJobFilter === 'all'
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-sky-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {currentLanguage === 'en' ? 'ALL' : 'TD'}
                  </span>
                  <span className="truncate">{t.topBar.allJobs}</span>
                </button>

                {jobs.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => {
                      setSelectedJobFilter(j.id);
                      setJobMenuOpen(false);
                    }}
                    className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                      selectedJobFilter === j.id
                        ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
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

                <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setJobMenuOpen(false);
                      setActiveTab('jobs');
                      setOpenCreateJobSignal((n) => n + 1);
                    }}
                    className="w-full min-h-[40px] flex items-center gap-2 px-3 rounded-xl text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.topBar.addNewJob}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Single Settings Gear Icon */}
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            aria-label={t.topBar.settingsAria}
            title={t.tabs.settings}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/80'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 sm:pb-10">
          {!isOnline && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-slate-500" />
              <span>{t.common.offlineBanner}</span>
            </div>
          )}

          {toastMessage && (
            <div
              role="status"
              className="mb-5 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
            >
              {toastMessage}
            </div>
          )}

          {isDataLoading && shifts.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.common.syncing}
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeView
                  profile={profile}
                  jobs={jobs}
                  shifts={filteredShifts}
                  currency={currency}
                  lang={currentLanguage}
                  onGoToClock={() => setActiveTab('clock')}
                  onGoToCalendar={() => setActiveTab('calendar')}
                  onGoToReport={() => setActiveTab('report')}
                  onGoToJobs={() => setActiveTab('jobs')}
                  onAddShift={(isoDate) => {
                    setEditingShift(null);
                    setShiftModalDate(isoDate);
                    setShiftModalOpen(true);
                  }}
                  onOpenOcr={() => setOcrModalOpen(true)}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarView
                  year={currentYear}
                  monthIndex={currentMonth}
                  shifts={filteredShifts}
                  currency={currency}
                  lang={currentLanguage}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                  onSelectYearMonth={handleSelectYearMonth}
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
                  onOpenOcr={() => setOcrModalOpen(true)}
                />
              )}

              {activeTab === 'clock' && (
                <ClockView
                  profile={profile}
                  jobs={jobs}
                  shifts={filteredShifts}
                  currency={currency}
                  lang={currentLanguage}
                  onUpdateClockState={async (state) => {
                    await updateActiveClockState(uid!, state);
                  }}
                  onSaveShift={async (input) => {
                    await createShift(uid!, input);
                    showToast(t.toasts.clockShiftSaved);
                  }}
                  onDeleteShift={handleDeleteShift}
                  onEditShift={(shift) => {
                    setEditingShift(shift);
                    setShiftModalDate(shift.date);
                    setShiftModalOpen(true);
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
                  payslipChecks={profile.payslipChecks}
                  deductionSettings={settingsFromProfile(profile)}
                  onSavePayslipCheck={async (periodKey, detail) => {
                    const next = { ...(profile.payslipChecks ?? {}) };
                    if (detail === null) {
                      delete next[periodKey];
                    } else {
                      next[periodKey] = detail;
                    }
                    await updateUserPreferences(uid!, { payslipChecks: next });
                  }}
                />
              )}

              {activeTab === 'jobs' && (
                <JobsView
                  jobs={jobs}
                  shifts={shifts}
                  currency={currency}
                  lang={currentLanguage}
                  openCreateSignal={openCreateJobSignal}
                  onCreateJob={async (input) => {
                    const id = await createJob(uid!, input);
                    showToast(t.toasts.jobCreated);
                    return id;
                  }}
                  onUpdateJob={async (id, input) => {
                    await updateJob(id, input);
                    showToast(t.toasts.jobUpdated);
                  }}
                  onDeleteJob={async (id) => {
                    await deleteJob(id);
                    showToast(t.toasts.jobDeleted);
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  profile={profile}
                  onUpdatePreferences={async (updates) => {
                    await updateUserPreferences(uid!, updates);
                    showToast(t.toasts.prefsUpdated);
                  }}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 640px) */}
      <nav
        aria-label={t.common.bottomNavLabel}
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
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
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-sky-700 dark:text-sky-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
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
        lang={currentLanguage}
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
        lang={currentLanguage}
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
