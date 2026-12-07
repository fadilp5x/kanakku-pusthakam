import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'ml';

const LANG_STORAGE_KEY = 'kanakpustakam_lang_v1';

export const TRANSLATIONS = {
  en: {
    appName: 'Kanakpustakam',
    appNameSub: 'കണക്കുപുസ്തകം',
    // Nav tabs
    navToday: 'Today',
    navDashboard: 'Dashboard',
    navSheet: 'Sheet',
    navWorkers: 'Workers',
    // Top bar & Auth
    signInGoogle: 'Sign in',
    signInWithGoogle: 'Sign in with Google',
    signedInAs: 'Signed in as',
    signOut: 'Sign Out',
    cloudSynced: 'Cloud Synced',
    localOnly: 'Local Device',
    telegramAutoBackup: 'Telegram Excel Backup',
    telegramSent: 'Excel sent to Telegram',
    telegramSending: 'Sending Excel...',
    telegramNotSetup: 'Add Bot Token & Channel in Secrets',
    sendExcelNow: 'Send Excel Now',
    adminOverview: 'Admin Overview',
    lockAdmin: 'Lock Admin',
    // Today Tab
    full: 'Full',
    half: 'Half',
    absent: 'Absent',
    ot: 'OT',
    paid: 'Paid',
    markPaid: 'Mark Paid',
    payAdvance: 'Pay / Advance',
    adv: 'Adv',
    noActiveWorkers: 'No active workers',
    addWorker: 'Add Worker',
    // Dashboard Tab
    dashboard: 'Dashboard',
    addExpense: 'Expense',
    pendingDue: 'Pending Due',
    paidTotal: 'Paid Total',
    workersCount: 'workers',
    dailyLog: 'Daily Log',
    unpaidDues: 'Unpaid Dues',
    worked: 'worked',
    totalOut: 'Total Out',
    cost: 'Cost',
    today: 'Today',
    yesterday: 'Yesterday',
    noActivityYet: 'No activity recorded yet',
    allDuesCleared: 'All dues cleared!',
    pay: 'Pay',
    // Sheet Tab
    sheet: 'Sheet',
    excel: 'Excel',
    worker: 'Worker',
    noWorkersYet: 'No workers yet',
    // Workers Tab
    workers: 'Workers',
    newWorker: 'New',
    activeWorkers: 'Active',
    inactiveWorkers: 'Inactive',
    cloudBackup: 'Cloud Backup',
    telegramBackupTitle: 'Telegram Auto-Backup',
    backupRestore: 'Local Backup & Restore',
    exportJson: 'Export JSON',
    restoreJson: 'Restore JSON',
    clearSampleData: 'Clear Sample Data',
    appPinLock: 'Site PIN Lock',
    edit: 'Edit',
    passbook: 'Passbook',
    deletePermanently: 'Delete Permanently',
    // Modals
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    undo: 'Undo',
    readOnlyMode: 'Read-Only Mirror',
    backToAdmin: 'Back to Admin',
    viewingAccount: 'Viewing Account',
    // Admin
    adminTitle: 'Admin Overview',
    adminSubtitle: 'All User Accounts & Sites',
    adminPinTitle: 'Admin PIN Lock',
    adminPinDesc: 'Enter your secret Admin PIN to view all user accounts and their workers.',
    adminPinSetupDesc: 'ADMIN_PIN secret is not set yet. Set a temporary Admin PIN for this session or add ADMIN_PIN in Settings -> Secrets.',
    unlockAdmin: 'Unlock Admin',
    setAdminPin: 'Set & Unlock Admin',
    totalUsers: 'Users',
    totalWorkersAll: 'Total Workers',
    activeWorkersAll: 'Active',
    viewFullAccount: 'View Full Details',
    searchUsers: 'Search user or site...',
    adminAuthRequired: 'Sign in with the Admin Google account to load all user sites from Firebase.',
    noSitesFound: 'No cloud user sites synced yet.',
    refresh: 'Refresh',
  },
  ml: {
    appName: 'കണക്കുപുസ്തകം',
    appNameSub: 'Kanakpustakam',
    // Nav tabs
    navToday: 'ഇന്ന്',
    navDashboard: 'ഡാഷ്‌ബോർഡ്',
    navSheet: 'ഷീറ്റ്',
    navWorkers: 'തൊഴിലാളികൾ',
    // Top bar & Auth
    signInGoogle: 'ലോഗിൻ',
    signInWithGoogle: 'ഗൂഗിൾ വഴി ലോഗിൻ ചെയ്യുക',
    signedInAs: 'ലോഗിൻ ചെയ്തത്',
    signOut: 'സൈൻ ഔട്ട്',
    cloudSynced: 'ക്ലൗഡ് സിങ്ക്',
    localOnly: 'ലോക്കൽ സേവ്',
    telegramAutoBackup: 'ടെലിഗ്രാം എക്സൽ ബാക്കപ്പ്',
    telegramSent: 'എക്സൽ ടെലിഗ്രാമിൽ അയച്ചു',
    telegramSending: 'എക്സൽ അയക്കുന്നു...',
    telegramNotSetup: 'സെറ്റിംഗ്സിൽ ബോട്ട് ടോക്കൺ നൽകുക',
    sendExcelNow: 'ഇപ്പോൾ എക്സൽ അയക്കുക',
    adminOverview: 'അഡ്മിൻ വ്യൂ',
    lockAdmin: 'അഡ്മിൻ ലോക്ക്',
    // Today Tab
    full: 'മുഴുവൻ',
    half: 'പകുതി',
    absent: 'അവധി',
    ot: 'OT',
    paid: 'നൽകി',
    markPaid: 'പണം നൽകി',
    payAdvance: 'പണം / അഡ്വാൻസ്',
    adv: 'അഡ്വാ.',
    noActiveWorkers: 'സജീവ തൊഴിലാളികൾ ഇല്ല',
    addWorker: 'തൊഴിലാളിയെ ചേർക്കുക',
    // Dashboard Tab
    dashboard: 'ഡാഷ്‌ബോർഡ്',
    addExpense: 'ചെലവ്',
    pendingDue: 'ബാക്കി തുക',
    paidTotal: 'ആകെ നൽകിയത്',
    workersCount: 'തൊഴിലാളികൾ',
    dailyLog: 'ദിവസക്കണക്ക്',
    unpaidDues: 'നൽകാനുള്ളത്',
    worked: 'പണി ചെയ്തു',
    totalOut: 'ആകെ ചെലവ്',
    cost: 'മൊത്തം',
    today: 'ഇന്ന്',
    yesterday: 'ഇന്നലെ',
    noActivityYet: 'ഇതുവരെ കണക്കുകൾ ഒന്നും ഇല്ല',
    allDuesCleared: 'എല്ലാ കുടിശ്ശികയും തീർത്തു!',
    pay: 'നൽകുക',
    // Sheet Tab
    sheet: 'ഷീറ്റ്',
    excel: 'എക്സൽ',
    worker: 'തൊഴിലാളി',
    noWorkersYet: 'തൊഴിലാളികൾ ആരും ഇല്ല',
    // Workers Tab
    workers: 'തൊഴിലാളികൾ',
    newWorker: 'പുതിയത്',
    activeWorkers: 'സജീവം',
    inactiveWorkers: 'നിഷ്ക്രിയം',
    cloudBackup: 'ക്ലൗഡ് ബാക്കപ്പ്',
    telegramBackupTitle: 'ടെലിഗ്രാം ഓട്ടോ ബാക്കപ്പ്',
    backupRestore: 'ലോക്കൽ ബാക്കപ്പ്',
    exportJson: 'JSON സേവ്',
    restoreJson: 'JSON റീസ്റ്റോർ',
    clearSampleData: 'സാമ്പിൾ ഡാറ്റ നീക്കുക',
    appPinLock: 'സൈറ്റ് പിൻ ലോക്ക്',
    edit: 'തിരുത്തുക',
    passbook: 'പാസ്ബുക്ക്',
    deletePermanently: 'സ്ഥിരമായി നീക്കുക',
    // Modals
    save: 'സേവ് ചെയ്യുക',
    cancel: 'റദ്ദാക്കുക',
    close: 'അടയ്ക്കുക',
    undo: 'തിരിച്ചെടുക്കുക',
    readOnlyMode: 'വായന മാത്രം',
    backToAdmin: 'അഡ്മിനിലേക്ക് മടങ്ങുക',
    viewingAccount: 'കാണുന്ന അക്കൗണ്ട്',
    // Admin
    adminTitle: 'അഡ്മിൻ അവലോകനം',
    adminSubtitle: 'എല്ലാ ഉപയോക്താക്കളും സൈറ്റുകളും',
    adminPinTitle: 'അഡ്മിൻ പിൻ ലോക്ക്',
    adminPinDesc: 'എല്ലാ ഉപയോക്താക്കളുടെയും കണക്കുകൾ കാണാൻ അഡ്മിൻ പിൻ നൽകുക.',
    adminPinSetupDesc: 'ADMIN_PIN സീക്രട്ട് ഇതുവരെ നൽകിയിട്ടില്ല. താൽക്കാലിക അഡ്മിൻ പിൻ സജ്ജമാക്കുക.',
    unlockAdmin: 'അഡ്മിൻ തുറക്കുക',
    setAdminPin: 'പിൻ സജ്ജമാക്കി തുറക്കുക',
    totalUsers: 'ഉപയോക്താക്കൾ',
    totalWorkersAll: 'ആകെ തൊഴിലാളികൾ',
    activeWorkersAll: 'സജീവം',
    viewFullAccount: 'പൂർണ്ണ വിവരങ്ങൾ കാണുക',
    searchUsers: 'ഉപയോക്താവിനെ തിരയുക...',
    adminAuthRequired: 'എല്ലാ സൈറ്റുകളും കാണാൻ അഡ്മിൻ ഗൂഗിൾ അക്കൗണ്ടിൽ ലോഗിൻ ചെയ്യുക.',
    noSitesFound: 'ക്ലൗഡിൽ സൈറ്റുകൾ ഒന്നും കണ്ടെത്തിയില്ല.',
    refresh: 'പുതുക്കുക',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (k) => TRANSLATIONS.en[k],
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ml' ? 'ml' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    document.documentElement.lang = lang === 'ml' ? 'ml' : 'en';
  }, [lang]);

  const setLang = (next: AppLanguage) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'ml' : 'en'));
  const t = (key: TranslationKey) => TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key];

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage() {
  return useContext(LanguageContext);
}
