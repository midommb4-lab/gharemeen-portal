import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Inbox,
  LogOut,
  PhoneCall,
  Printer,
  Save,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogleForApp,
  signOutApp,
} from './services/firebase';
import {
  clearAccessToken,
  hasValidAccessToken,
  initGoogleAuth,
  isGsiClientConfigured,
} from './services/googleAuth';
import {
  appendRowsToGoogleSheet,
  DEFAULT_SHEET_TAB,
  DEFAULT_SPREADSHEET_ID,
  DEFAULT_SPREADSHEET_TITLE,
  getSpreadsheetUrl,
  readSheetDataRows,
  VOLUNTEER_SPREADSHEET_ID,
} from './services/googleSheets';
import {
  ADMIN_RESEARCHER_EMAIL,
  getUserRoleLabel,
  isManagerUser,
  normalizeEmail,
} from './services/roles';
import {
  buildSheetRowValues,
  createEmptyDebtorForm,
  createEmptyHouseholdForm,
  createEmptyOfficeExtras,
  extractBirthDateFromNationalId,
  type CaseDocument,
  type ContactStatus,
  type DebtorFormData,
  type HouseholdFormData,
  type OfficeSheetExtras,
  type ResearcherProfile,
} from './types/forms';
import { DebtorForm } from './components/DebtorForm';
import { HouseholdForm } from './components/HouseholdForm';
import { DischargeSheetView } from './components/DischargeSheetView';
import { CaseNavigator } from './components/CaseNavigator';
import { ManagerDashboard } from './components/ManagerDashboard';
import { ContactStatusPage } from './components/ContactStatusPage';
import { AssignedCasesPage } from './components/AssignedCasesPage';
import { RequiredDocumentsPage } from './components/RequiredDocumentsPage';
import { GoogleAuthorizeButton } from './components/GoogleAuthorizeButton';
import { ConfirmModal } from './components/ConfirmModal';
import { SheetSettingsModal } from './components/SheetSettingsModal';
import {
  reassembleChunksToPdfBlob,
  splitPdfBytesToBase64Chunks,
} from './utils/pdfBundle';
import type {
  CaseDocCategory,
  CasePdfPackageMeta,
  LocalDocumentAttachment,
  RequiredDocumentItem,
} from './utils/requiredDocs';
import { excelRowToCasePayload, type ParsedExcelCaseRow } from './utils/xlsxImport';
import {
  cleanupAfterPrint,
  prepareForPrint,
  triggerSingleSheetPrint,
} from './utils/printFit';

type ActiveTab =
  | 'manager'
  | 'assigned'
  | 'debtor'
  | 'household'
  | 'contact'
  | 'documents'
  | 'sheet';

interface PendingSheetSync {
  caseDocs: CaseDocument[];
  actionDescription: string;
}

type PendingNavigationTarget =
  | { kind: 'new' }
  | { kind: 'case'; caseDoc: CaseDocument; targetTab?: ActiveTab };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('debtor');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const isManager = useMemo(() => isManagerUser(user), [user]);

  // Form states
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);
  const [debtorForm, setDebtorForm] = useState<DebtorFormData>(createEmptyDebtorForm);
  const [householdForm, setHouseholdForm] = useState<HouseholdFormData>(createEmptyHouseholdForm);
  const [officeExtras, setOfficeExtras] = useState<OfficeSheetExtras>(createEmptyOfficeExtras);

  // Assignment & contact status for currently open case
  const [assignedToEmail, setAssignedToEmail] = useState<string>('');
  const [assignedToName, setAssignedToName] = useState<string>('');
  const [contactStatus, setContactStatus] = useState<ContactStatus>('جديدة');
  const [contactedByName, setContactedByName] = useState<string>('');
  const [contactedAt, setContactedAt] = useState<string>('');
  const [contactNotes, setContactNotes] = useState<string>('');

  // Dirty + Auto-save every 10 seconds state
  const [isDirty, setIsDirty] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [lastAutoSaveAt, setLastAutoSaveAt] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<PendingNavigationTarget | null>(null);

  // Persisted data from Firestore (live + persistent offline cache)
  const [cases, setCases] = useState<CaseDocument[]>([]);
  const [researchers, setResearchers] = useState<ResearcherProfile[]>([]);
  const [pdfPackagesMap, setPdfPackagesMap] = useState<Record<string, CasePdfPackageMeta>>({});

  // Dual Admin + Researcher: midommb4@gmail.com is always available in the researchers list
  const effectiveResearchers = useMemo<ResearcherProfile[]>(() => {
    const adminEmail = normalizeEmail(ADMIN_RESEARCHER_EMAIL);
    const hasAdminEntry = researchers.some((r) => normalizeEmail(r.email) === adminEmail);
    if (hasAdminEntry) return researchers;
    return [
      {
        id: adminEmail,
        name:
          user && isManagerUser(user)
            ? `${user.displayName || 'المسؤول'} (أدمن + باحث)`
            : 'أدمن وباحث (midommb4)',
        email: adminEmail,
        code: 'ADMIN',
        active: true,
        createdAt: '',
        updatedAt: '',
      },
      ...researchers,
    ];
  }, [researchers, user]);

  const myAssignedCount = useMemo(() => {
    const myEm = normalizeEmail(user?.email);
    if (!myEm) return 0;
    return cases.filter((c) => normalizeEmail(c.assignedToEmail) === myEm).length;
  }, [cases, user]);

  // Linked online Google Sheet settings (Manager only)
  const [spreadsheetId, setSpreadsheetId] = useState<string>(DEFAULT_SPREADSHEET_ID);
  const [spreadsheetTitle, setSpreadsheetTitle] = useState<string>(DEFAULT_SPREADSHEET_TITLE);
  const [sheetTabName, setSheetTabName] = useState<string>(DEFAULT_SHEET_TAB);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Google Sheets sync & status state
  const [saving, setSaving] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [pendingSync, setPendingSync] = useState<PendingSheetSync | null>(null);
  const [remoteRows, setRemoteRows] = useState<string[][] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // Banners / alerts
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [showOpenInBrowserLink, setShowOpenInBrowserLink] = useState(false);

  const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (isGsiClientConfigured()) {
      initGoogleAuth();
    }
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeprint', prepareForPrint);
    window.addEventListener('afterprint', cleanupAfterPrint);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeprint', prepareForPrint);
      window.removeEventListener('afterprint', cleanupAfterPrint);
    };
  }, []);

  // Auth listener + role-scoped Firestore listeners (strict researcher isolation!)
  useEffect(() => {
    let unsubCasesA: Unsubscribe | null = null;
    let unsubCasesB: Unsubscribe | null = null;
    let unsubPdfsA: Unsubscribe | null = null;
    let unsubPdfsB: Unsubscribe | null = null;
    let unsubResearchers: Unsubscribe | null = null;
    let unsubSettings: Unsubscribe | null = null;

    const cleanupListeners = () => {
      unsubCasesA?.();
      unsubCasesB?.();
      unsubPdfsA?.();
      unsubPdfsB?.();
      unsubResearchers?.();
      unsubSettings?.();
      unsubCasesA = unsubCasesB = unsubPdfsA = unsubPdfsB = unsubResearchers = unsubSettings = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      cleanupListeners();
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser) {
        clearAccessToken();
        setCases([]);
        setResearchers([]);
        setPdfPackagesMap({});
        setRemoteRows(null);
        return;
      }

      const managerFlag = isManagerUser(currentUser);

      if (managerFlag) {
        // Manager sees ALL compiled PDF packages
        unsubPdfsA = onSnapshot(
          collection(db, 'casePdfPackages'),
          { includeMetadataChanges: true },
          (snap) => {
            const next: Record<string, CasePdfPackageMeta> = {};
            snap.docs.forEach((d) => {
              next[d.id] = d.data() as CasePdfPackageMeta;
            });
            setPdfPackagesMap(next);
          },
          (err) => {
            console.error('casePdfPackages list error:', err);
          }
        );

        // Manager sees ALL cases across ALL researchers in real time
        unsubCasesA = onSnapshot(
          collection(db, 'cases'),
          { includeMetadataChanges: true },
          (snap) => {
            const list: CaseDocument[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CaseDocument, 'id'>),
            }));
            list.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
            setCases(list);
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'cases');
            } catch (e) {
              setErrorBanner(
                e instanceof Error ? e.message : 'تعذر قراءة الحالات المحفوظة.'
              );
            }
          }
        );

        // Manager listens to researchers directory
        unsubResearchers = onSnapshot(
          collection(db, 'researchers'),
          { includeMetadataChanges: true },
          (snap) => {
            const list: ResearcherProfile[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ResearcherProfile, 'id'>),
            }));
            list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
            setResearchers(list);
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'researchers');
            } catch (e) {
              console.error(e);
            }
          }
        );

        // Manager listens to her private online Google Sheet settings
        const settingsRef = doc(db, 'userSettings', currentUser.uid);
        unsubSettings = onSnapshot(
          settingsRef,
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              if (typeof d.spreadsheetId === 'string' && d.spreadsheetId) {
                setSpreadsheetId(d.spreadsheetId);
              }
              if (typeof d.spreadsheetTitle === 'string' && d.spreadsheetTitle) {
                setSpreadsheetTitle(d.spreadsheetTitle);
              }
              if (typeof d.sheetTabName === 'string' && d.sheetTabName) {
                setSheetTabName(d.sheetTabName);
              }
            }
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.GET, `userSettings/${currentUser.uid}`);
            } catch (e) {
              console.error(e);
            }
          }
        );
      } else {
        // Researcher sees ONLY cases assigned to their email OR created by them (strict isolation)
        const ownedMap = new Map<string, CaseDocument>();
        const assignedMap = new Map<string, CaseDocument>();

        const emitMerged = () => {
          const merged = new Map<string, CaseDocument>();
          ownedMap.forEach((v, k) => merged.set(k, v));
          assignedMap.forEach((v, k) => merged.set(k, v));
          const list = Array.from(merged.values());
          list.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
          setCases(list);
        };

        const ownedQ = query(
          collection(db, 'cases'),
          where('ownerId', '==', currentUser.uid),
          where('assignedToEmail', '==', '')
        );
        unsubCasesA = onSnapshot(
          ownedQ,
          { includeMetadataChanges: true },
          (snap) => {
            ownedMap.clear();
            snap.docs.forEach((d) =>
              ownedMap.set(d.id, { id: d.id, ...(d.data() as Omit<CaseDocument, 'id'>) })
            );
            emitMerged();
          },
          (err) => {
            const code = (err as { code?: string })?.code || '';
            try {
              handleFirestoreError(err, OperationType.LIST, 'cases (owned)');
            } catch {
              setErrorBanner(
                code === 'permission-denied' ||
                  (err instanceof Error && err.message.toLowerCase().includes('permission'))
                  ? 'هذا الحساب غير مفعّل أو غير مسجل في قائمة الباحثين. يرجى من المديرة إضافة البريد في لوحة المديرة.'
                  : 'تعذر قراءة الحالات المسندة إليك.'
              );
            }
          }
        );

        const emailLower = normalizeEmail(currentUser.email);
        if (emailLower) {
          const assignedQ = query(
            collection(db, 'cases'),
            where('assignedToEmail', '==', emailLower)
          );
          unsubCasesB = onSnapshot(
            assignedQ,
            { includeMetadataChanges: true },
            (snap) => {
              assignedMap.clear();
              snap.docs.forEach((d) =>
                assignedMap.set(d.id, { id: d.id, ...(d.data() as Omit<CaseDocument, 'id'>) })
              );
              emitMerged();
            },
            (err) => {
              const code = (err as { code?: string })?.code || '';
              try {
                handleFirestoreError(err, OperationType.LIST, 'cases (assigned)');
              } catch {
                if (code === 'permission-denied') {
                  setErrorBanner(
                    'هذا الحساب غير مفعّل أو غير مسجل في قائمة الباحثين. يرجى من المديرة إضافة البريد في لوحة المديرة.'
                  );
                }
              }
            }
          );
        }

        const ownedPdfs = new Map<string, CasePdfPackageMeta>();
        const assignedPdfs = new Map<string, CasePdfPackageMeta>();
        const emitMergedPdfs = () => {
          const next: Record<string, CasePdfPackageMeta> = {};
          ownedPdfs.forEach((v, k) => {
            next[k] = v;
          });
          assignedPdfs.forEach((v, k) => {
            next[k] = v;
          });
          setPdfPackagesMap(next);
        };

        unsubPdfsA = onSnapshot(
          query(
            collection(db, 'casePdfPackages'),
            where('ownerId', '==', currentUser.uid),
            where('assignedToEmail', '==', '')
          ),
          { includeMetadataChanges: true },
          (snap) => {
            ownedPdfs.clear();
            snap.docs.forEach((d) => {
              ownedPdfs.set(d.id, d.data() as CasePdfPackageMeta);
            });
            emitMergedPdfs();
          },
          (err) => {
            console.error('casePdfPackages owned error:', err);
          }
        );

        if (emailLower) {
          unsubPdfsB = onSnapshot(
            query(
              collection(db, 'casePdfPackages'),
              where('assignedToEmail', '==', emailLower)
            ),
            { includeMetadataChanges: true },
            (snap) => {
              assignedPdfs.clear();
              snap.docs.forEach((d) => {
                assignedPdfs.set(d.id, d.data() as CasePdfPackageMeta);
              });
              emitMergedPdfs();
            },
            (err) => {
              console.error('casePdfPackages assigned error:', err);
            }
          );
        }
      }
    });

    return () => {
      cleanupListeners();
      unsubAuth();
    };
  }, []);

  // Dirty-aware setters
  const updateDebtorForm = (updater: (prev: DebtorFormData) => DebtorFormData) => {
    setDebtorForm(updater);
    setIsDirty(true);
  };

  const updateHouseholdForm = (
    updater: (prev: HouseholdFormData) => HouseholdFormData
  ) => {
    setHouseholdForm(updater);
    setIsDirty(true);
  };

  // Two-way sync of shared debtor fields between Form 1 and Form 2
  const handleSyncFromDebtor = (field: string, value: string) => {
    setHouseholdForm((prev) => {
      switch (field) {
        case 'name':
          return { ...prev, debtorFullName: value };
        case 'nickname':
          return { ...prev, nickname: value };
        case 'gender':
          return {
            ...prev,
            genderCode: value === 'ذكر' ? '1' : value === 'أنثى' ? '2' : '',
          };
        case 'nationalId':
          return { ...prev, nationalId: value };
        case 'phone1':
          return { ...prev, phone1: value };
        case 'phone2':
          return { ...prev, phone2: value };
        case 'governorate':
          return { ...prev, governorate: value };
        case 'district':
          return { ...prev, district: value };
        case 'villageOrNeighborhood':
          return { ...prev, village: value };
        case 'detailedAddress':
          return { ...prev, detailedAddress: value };
        default:
          return prev;
      }
    });
  };

  const handleSyncFromHousehold = (field: string, value: string) => {
    setDebtorForm((prev) => {
      switch (field) {
        case 'debtorFullName':
          return { ...prev, name: value };
        case 'nickname':
          return { ...prev, nickname: value };
        case 'genderCode':
          return {
            ...prev,
            gender: value === '1' ? 'ذكر' : value === '2' ? 'أنثى' : '',
          };
        case 'nationalId': {
          const autoBirthDate = extractBirthDateFromNationalId(value);
          return {
            ...prev,
            nationalId: value,
            ...(autoBirthDate ? { birthDate: autoBirthDate } : {}),
          };
        }
        case 'phone1':
          return { ...prev, phone1: value };
        case 'phone2':
          return { ...prev, phone2: value };
        case 'governorate':
          return { ...prev, governorate: value };
        case 'district':
          return { ...prev, district: value };
        case 'village':
          return { ...prev, villageOrNeighborhood: value };
        case 'detailedAddress':
          return { ...prev, detailedAddress: value };
        default:
          return prev;
      }
    });
  };

  const nextSerialNumber = useMemo(() => {
    if (editingCaseId) {
      const existing = cases.find((c) => c.id === editingCaseId);
      if (existing) return existing.serialNumber;
    }
    const maxSerial = cases.reduce((acc, c) => Math.max(acc, c.serialNumber || 0), 0);
    return maxSerial + 1;
  }, [cases, editingCaseId]);

  const liveSheetRowPreview = useMemo(
    () => buildSheetRowValues(nextSerialNumber, debtorForm, householdForm, officeExtras),
    [nextSerialNumber, debtorForm, householdForm, officeExtras]
  );

  const unsyncedCases = useMemo(
    () => cases.filter((c) => !c.googleSheetSynced),
    [cases]
  );

  const handleSignIn = async (requestSheetsScope = false): Promise<User | null> => {
    if (!navigator.onLine) {
      setErrorBanner(
        'لا يوجد اتصال بالإنترنت حالياً لتسجيل الدخول. بمجرد تسجيل الدخول مرة واحدة أونلاين سيظل حسابك محفوظاً ويعمل الموقع أوفلاين بالكامل.'
      );
      return null;
    }
    setErrorBanner(null);
    setShowOpenInBrowserLink(false);
    try {
      const { user: signedInUser } = await signInWithGoogleForApp(requestSheetsScope);
      const roleLabel = getUserRoleLabel(signedInUser);
      setSuccessBanner(`تم تسجيل الدخول بنجاح (${roleLabel}) وتفعيل الحفظ التلقائي كل 10 ثوانٍ.`);
      return signedInUser;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowOpenInBrowserLink(true);
      }
      setErrorBanner(`تعذر إتمام تسجيل الدخول بحساب Google: ${msg}`);
      return null;
    }
  };

  const applyNewCaseImmediate = () => {
    setEditingCaseId(null);
    setDebtorForm(createEmptyDebtorForm());
    setHouseholdForm(createEmptyHouseholdForm());
    setOfficeExtras(createEmptyOfficeExtras());
    // Dual Admin+Researcher defaults new self-created cases to themselves as researcher too
    setAssignedToEmail(user ? normalizeEmail(user.email) : '');
    setAssignedToName(user ? user.displayName || user.email || '' : '');
    setContactStatus('جديدة');
    setContactedByName('');
    setContactedAt('');
    setContactNotes('');
    setIsDirty(false);
    setLastAutoSaveAt(null);
    setActiveTab((prev) =>
      prev === 'sheet' || prev === 'manager' || prev === 'assigned' ? 'debtor' : prev
    );
    setErrorBanner(null);
  };

  const applyLoadCaseImmediate = (c: CaseDocument, targetTab?: ActiveTab) => {
    try {
      const parsedDebtor = JSON.parse(c.debtorFormJson) as DebtorFormData;
      const parsedHousehold = JSON.parse(c.householdFormJson) as HouseholdFormData;
      setDebtorForm(parsedDebtor);
      setHouseholdForm(parsedHousehold);
      setOfficeExtras({
        debtAmount: c.sheetRowValues[10] || '',
        creditorName: c.sheetRowValues[11] || '',
        matchingStatus: c.sheetRowValues[12] || '',
        officeNotes: c.sheetRowValues[24] || '',
      });
      setAssignedToEmail(c.assignedToEmail || '');
      setAssignedToName(c.assignedToName || '');
      setContactStatus(c.contactStatus || 'جديدة');
      setContactedByName(c.contactedByName || '');
      setContactedAt(c.contactedAt || '');
      setContactNotes(c.contactNotes || '');
      setEditingCaseId(c.id);
      setIsDirty(false);
      setActiveTab((prev) =>
        targetTab ||
        (prev === 'sheet' || prev === 'manager' || prev === 'assigned' ? 'debtor' : prev)
      );
      setErrorBanner(null);
      setSuccessBanner(
        `تم فتح حالة #${c.serialNumber}: ${c.debtorName || 'بدون اسم'}`
      );
    } catch {
      setErrorBanner('تعذر قراءة تفاصيل هذه الحالة.');
    }
  };

  const requestNavigateToNewCase = () => {
    if (isDirty) {
      setPendingNav({ kind: 'new' });
      return;
    }
    applyNewCaseImmediate();
    setSuccessBanner('تم فتح استمارة لحالة جديدة.');
  };

  const requestNavigateToCase = (c: CaseDocument, targetTab?: ActiveTab) => {
    if (
      c.id === editingCaseId &&
      activeTab !== 'sheet' &&
      activeTab !== 'manager' &&
      activeTab !== 'assigned' &&
      !targetTab
    ) {
      return;
    }
    if (c.id === editingCaseId && targetTab) {
      setActiveTab(targetTab);
      return;
    }
    if (isDirty) {
      setPendingNav({ kind: 'case', caseDoc: c, targetTab });
      return;
    }
    applyLoadCaseImmediate(c, targetTab);
  };

  const saveCurrentCase = useCallback(
    async (opts: {
      promptGoogleSheet: boolean;
      openNewAfter?: boolean;
      silentAutoSave?: boolean;
    }): Promise<CaseDocument | null> => {
      const debtorName = (debtorForm.name || householdForm.debtorFullName).trim();
      if (!debtorName) {
        if (!opts.silentAutoSave) {
          setErrorBanner('يرجى إدخال اسم الغارم أولاً قبل الحفظ.');
        }
        return null;
      }

      const currentUser = auth.currentUser;
      if (!currentUser) {
        if (opts.silentAutoSave) return null;
        if (!navigator.onLine) {
          setErrorBanner(
            'يرجى تسجيل الدخول بحساب Google مرة واحدة أثناء وجود إنترنت لتفعيل الحفظ التلقائي والأوفلاين على هذا الجهاز.'
          );
          return null;
        }
        const signed = await handleSignIn(false);
        if (!signed) return null;
      }

      const activeUser = auth.currentUser!;
      const activeIsManager = isManagerUser(activeUser);

      if (opts.silentAutoSave) {
        setAutoSaving(true);
      } else {
        setSaving(true);
        setErrorBanner(null);
        setSuccessBanner(null);
      }

      try {
        const now = new Date().toISOString();
        const existing = editingCaseId
          ? cases.find((c) => c.id === editingCaseId)
          : undefined;
        const caseId =
          existing?.id || `case_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const serialNumber = existing?.serialNumber || nextSerialNumber;

        // If researcher name in HouseholdForm is empty, default to signed-in researcher name
        const effectiveHousehold: HouseholdFormData = {
          ...householdForm,
          researcherName:
            householdForm.researcherName ||
            assignedToName ||
            activeUser.displayName ||
            '',
        };

        const rowValues = buildSheetRowValues(
          serialNumber,
          debtorForm,
          effectiveHousehold,
          officeExtras
        );

        const resolvedAssignedEmail = existing
          ? activeIsManager
            ? normalizeEmail(assignedToEmail)
            : existing.assignedToEmail
          : activeIsManager && assignedToEmail
          ? normalizeEmail(assignedToEmail)
          : normalizeEmail(activeUser.email);

        const resolvedAssignedName = existing
          ? activeIsManager
            ? assignedToName
            : existing.assignedToName
          : activeIsManager && assignedToEmail
          ? assignedToName
          : activeUser.displayName || activeUser.email || '';

        const payload: Omit<CaseDocument, 'id'> = {
          ownerId: existing?.ownerId || activeUser.uid,
          serialNumber,
          debtorName: debtorName.slice(0, 160),
          nationalId: (debtorForm.nationalId || effectiveHousehold.nationalId)
            .trim()
            .slice(0, 32),
          governorate: (debtorForm.governorate || effectiveHousehold.governorate)
            .trim()
            .slice(0, 80),
          eligibility: debtorForm.eligibilityResult,
          assignedToEmail: resolvedAssignedEmail.slice(0, 160),
          assignedToName: resolvedAssignedName.slice(0, 120),
          contactStatus: contactStatus || 'جديدة',
          contactedByName: contactedByName.slice(0, 120),
          contactedAt: contactedAt.slice(0, 40),
          contactNotes: contactNotes.slice(0, 500),
          sheetRowValues: rowValues.map((v) => String(v ?? '').slice(0, 500)),
          debtorFormJson: JSON.stringify(debtorForm),
          householdFormJson: JSON.stringify(effectiveHousehold),
          // Whenever a researcher updates a case, mark unsynced so Manager sees updated row ready for Master Sheet!
          googleSheetSynced: activeIsManager ? existing?.googleSheetSynced || false : false,
          googleSheetId: existing?.googleSheetId || (activeIsManager ? spreadsheetId : ''),
          googleSheetSyncedAt: existing?.googleSheetSyncedAt || '',
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };

        const ref = doc(db, 'cases', caseId);
        if (navigator.onLine) {
          try {
            await setDoc(ref, payload);
            if (activeIsManager && existing && pdfPackagesMap[caseId]) {
              await updateDoc(doc(db, 'casePdfPackages', caseId), {
                assignedToEmail: resolvedAssignedEmail.slice(0, 160),
                updatedAt: now,
              }).catch(() => {});
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `cases/${caseId}`);
          }
        } else {
          // Offline mode: write immediately to persistent IndexedDB cache without blocking
          setDoc(ref, payload).catch((err) => {
            console.error('Queued offline write failed on sync:', err);
          });
        }

        const savedDoc: CaseDocument = { id: caseId, ...payload };
        setEditingCaseId(caseId);
        setIsDirty(false);
        setLastAutoSaveAt(
          new Date().toLocaleTimeString('ar-EG', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        if (opts.silentAutoSave) {
          return savedDoc;
        }

        if (opts.openNewAfter) {
          applyNewCaseImmediate();
          setSuccessBanner(
            navigator.onLine
              ? `تم حفظ حالة "${debtorName}" (#${serialNumber}) وفتح حالة جديدة.`
              : `تم حفظ حالة "${debtorName}" (#${serialNumber}) أوفلاين وفتح حالة جديدة.`
          );
          return savedDoc;
        }

        if (!navigator.onLine) {
          setSuccessBanner(
            `تم حفظ حالة "${debtorName}" (#${serialNumber}) أوفلاين بنجاح وستتزامن تلقائياً فور عودة الإنترنت.`
          );
          return savedDoc;
        }

        if (opts.promptGoogleSheet && activeIsManager) {
          setPendingSync({
            caseDocs: [savedDoc],
            actionDescription: 'إضافة صف الحالة إلى شيت المتطوعين الأونلاين',
          });
          setSuccessBanner('تم حفظ الاستمارة بنجاح. أكّد الآن ترحيل الصف إلى شيت المتطوعين الأونلاين.');
        } else {
          setSuccessBanner(
            activeIsManager
              ? `تم حفظ حالة "${debtorName}" (#${serialNumber}) بنجاح.`
              : `تم حفظ حالة "${debtorName}" (#${serialNumber}) بنجاح في حسابك ولوحة الإدارة.`
          );
        }

        return savedDoc;
      } catch (err) {
        if (!opts.silentAutoSave) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          const isPermDenied = rawMsg.toLowerCase().includes('permission');
          setErrorBanner(
            isPermDenied
              ? 'تعذر الحفظ: هذا الحساب غير مفعّل ضمن الباحثين المصرح لهم أو لا يملك صلاحية تعديل هذه الحالة.'
              : rawMsg.startsWith('{')
              ? 'تعذر حفظ الحالة على السحابة. يرجى التحقق من الاتصال والصلاحيات.'
              : rawMsg || 'حدث خطأ أثناء الحفظ.'
          );
        }
        return null;
      } finally {
        if (opts.silentAutoSave) {
          setAutoSaving(false);
        } else {
          setSaving(false);
        }
      }
    },
    [
      debtorForm,
      householdForm,
      officeExtras,
      editingCaseId,
      cases,
      nextSerialNumber,
      assignedToEmail,
      assignedToName,
      contactStatus,
      contactedByName,
      contactedAt,
      contactNotes,
      spreadsheetId,
    ]
  );

  // ==================== 10-SECOND AUTO-SAVE (ONLINE & OFFLINE) ====================
  const autoSaveRef = useRef(saveCurrentCase);
  autoSaveRef.current = saveCurrentCase;

  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;

  const busyRef = useRef(saving || autoSaving);
  busyRef.current = saving || autoSaving;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!dirtyRef.current || busyRef.current || !auth.currentUser) return;
      void autoSaveRef.current({
        promptGoogleSheet: false,
        openNewAfter: false,
        silentAutoSave: true,
      });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSaveCaseAndPromptSheet = () =>
    saveCurrentCase({ promptGoogleSheet: isManager, openNewAfter: false });

  const handleSaveAndNewCase = () =>
    saveCurrentCase({ promptGoogleSheet: false, openNewAfter: true });

  const handleChangeContactStatus = (nextStatus: ContactStatus) => {
    setContactStatus(nextStatus);
    if (nextStatus !== 'جديدة') {
      setContactedByName(
        user?.displayName || user?.email || householdForm.researcherName || 'باحث'
      );
      setContactedAt(new Date().toISOString());
    }
    setIsDirty(true);
  };

  const handleQuickUpdateCaseStatus = async (
    c: CaseDocument,
    nextStatus: ContactStatus
  ) => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setErrorBanner('يرجى تسجيل الدخول بحساب Google أولاً لتحديث موقف التواصل.');
      return;
    }
    const now = new Date().toISOString();
    const byName =
      nextStatus === 'جديدة'
        ? ''
        : (activeUser.displayName || activeUser.email || c.assignedToName || 'باحث').slice(0, 120);
    const at = nextStatus === 'جديدة' ? '' : now;

    if (c.id === editingCaseId) {
      setContactStatus(nextStatus);
      setContactedByName(byName);
      setContactedAt(at);
    }

    const patch = {
      contactStatus: nextStatus,
      contactedByName: byName,
      contactedAt: at,
      googleSheetSynced: isManagerUser(activeUser) ? c.googleSheetSynced : false,
      updatedAt: now,
    };

    const ref = doc(db, 'cases', c.id);
    if (navigator.onLine) {
      try {
        await updateDoc(ref, patch);
        setSuccessBanner(`تم تحديث موقف التواصل لحالة #${c.serialNumber} (${c.debtorName}) إلى "${nextStatus}".`);
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        setErrorBanner(
          rawMsg.toLowerCase().includes('permission')
            ? 'تعذر التحديث: تأكد من تفعيل الحساب ضمن فريق الباحثين.'
            : 'تعذر تحديث موقف التواصل.'
        );
      }
    } else {
      updateDoc(ref, patch).catch((err) => console.error('Offline contact update failed:', err));
      setSuccessBanner(`تم حفظ موقف التواصل "${nextStatus}" لحالة #${c.serialNumber} أوفلاين.`);
    }
  };

  // ==================== MANAGER ACTIONS ====================
  const handleAddResearcher = async (r: { name: string; email: string; code: string }) => {
    if (!isManager) return;
    const now = new Date().toISOString();
    const emailKey = normalizeEmail(r.email).slice(0, 160);
    if (!emailKey || emailKey.includes('/')) {
      setErrorBanner('البريد الإلكتروني للباحث غير صالح.');
      return;
    }
    if (researchers.some((x) => normalizeEmail(x.email) === emailKey)) {
      setErrorBanner('هذا الباحث مضاف بالفعل في الفريق.');
      return;
    }
    // Researcher docs are keyed by lowercase email so Firestore rules can allowlist them
    const id = emailKey;
    const payload = {
      name: r.name.slice(0, 120),
      email: emailKey,
      code: r.code.slice(0, 32),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    const ref = doc(db, 'researchers', id);
    try {
      await setDoc(ref, payload);
      setSuccessBanner(`تم إضافة الباحث "${r.name}" (${payload.email}) إلى الفريق.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `researchers/${id}`);
    }
  };

  const handleDeleteResearcher = async (r: ResearcherProfile) => {
    if (!isManager) return;
    if (normalizeEmail(r.email) === normalizeEmail(ADMIN_RESEARCHER_EMAIL)) {
      setErrorBanner('لا يمكن حذف الحساب الأساسي (أدمن + باحث).');
      return;
    }
    if (!window.confirm(`هل تريد حذف الباحث "${r.name}" من القائمة؟`)) return;
    try {
      await deleteDoc(doc(db, 'researchers', r.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `researchers/${r.id}`);
    }
  };

  const createManagerCaseDoc = async (
    serialNumber: number,
    input: {
      debtorName: string;
      nationalId: string;
      phone1: string;
      governorate: string;
      district: string;
      legalStatus: string;
      debtAmount: string;
      creditorName: string;
      assignedToEmail: string;
      assignedToName: string;
    }
  ) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isManager) return;

    const now = new Date().toISOString();
    const caseId = `case_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const autoBirth = extractBirthDateFromNationalId(input.nationalId);
    const dForm = createEmptyDebtorForm();
    dForm.name = input.debtorName;
    dForm.nationalId = input.nationalId;
    if (autoBirth) dForm.birthDate = autoBirth;
    dForm.phone1 = input.phone1;
    dForm.governorate = input.governorate;
    dForm.district = input.district;
    dForm.legalStatus = input.legalStatus;

    const hForm = createEmptyHouseholdForm();
    hForm.debtorFullName = input.debtorName;
    hForm.nationalId = input.nationalId;
    hForm.phone1 = input.phone1;
    hForm.governorate = input.governorate;
    hForm.district = input.district;
    hForm.researcherName = input.assignedToName;

    const extras = createEmptyOfficeExtras();
    extras.debtAmount = input.debtAmount;
    extras.creditorName = input.creditorName;

    const rowValues = buildSheetRowValues(serialNumber, dForm, hForm, extras);

    const payload: Omit<CaseDocument, 'id'> = {
      ownerId: activeUser.uid,
      serialNumber,
      debtorName: input.debtorName.slice(0, 160),
      nationalId: input.nationalId.slice(0, 32),
      governorate: input.governorate.slice(0, 80),
      eligibility: '',
      assignedToEmail: normalizeEmail(input.assignedToEmail).slice(0, 160),
      assignedToName: input.assignedToName.slice(0, 120),
      contactStatus: 'جديدة',
      contactedByName: '',
      contactedAt: '',
      contactNotes: '',
      sheetRowValues: rowValues.map((v) => String(v ?? '').slice(0, 500)),
      debtorFormJson: JSON.stringify(dForm),
      householdFormJson: JSON.stringify(hForm),
      googleSheetSynced: false,
      googleSheetId: spreadsheetId,
      googleSheetSyncedAt: '',
      createdAt: now,
      updatedAt: now,
    };

    const ref = doc(db, 'cases', caseId);
    try {
      await setDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cases/${caseId}`);
    }
  };

  const handleCreateAssignedCase = async (input: {
    debtorName: string;
    nationalId: string;
    phone1: string;
    governorate: string;
    district: string;
    legalStatus: string;
    debtAmount: string;
    creditorName: string;
    assignedToEmail: string;
    assignedToName: string;
  }) => {
    const maxSerial = cases.reduce((acc, c) => Math.max(acc, c.serialNumber || 0), 0);
    await createManagerCaseDoc(maxSerial + 1, input);
    setSuccessBanner(
      input.assignedToName
        ? `تم رفع حالة "${input.debtorName}" وإسنادها إلى الباحث ${input.assignedToName}.`
        : `تم رفع حالة "${input.debtorName}" بنجاح.`
    );
  };

  const handleBulkImportCases = async (
    rows: Array<{
      debtorName: string;
      nationalId: string;
      phone1: string;
      governorate: string;
      district: string;
      legalStatus: string;
      debtAmount: string;
      creditorName: string;
    }>,
    assignMode: 'round_robin' | string
  ) => {
    const maxSerial = cases.reduce((acc, c) => Math.max(acc, c.serialNumber || 0), 0);
    const activeRes = effectiveResearchers.filter((r) => r.active !== false);

    for (let i = 0; i < rows.length; i++) {
      let targetEmail = '';
      let targetName = '';
      if (assignMode === 'round_robin' && activeRes.length > 0) {
        const picked = activeRes[i % activeRes.length];
        targetEmail = picked.email;
        targetName = picked.name;
      } else if (assignMode && assignMode !== 'round_robin') {
        const found = effectiveResearchers.find((r) => r.email === assignMode);
        if (found) {
          targetEmail = found.email;
          targetName = found.name;
        }
      }
      await createManagerCaseDoc(maxSerial + i + 1, {
        ...rows[i],
        assignedToEmail: targetEmail,
        assignedToName: targetName,
      });
    }
    setSuccessBanner(`تم استيراد وتوزيع ${rows.length} حالة بنجاح.`);
  };

  const handleImportExcelFileRows = async (
    rows: ParsedExcelCaseRow[],
    assignMode: 'round_robin' | string
  ) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isManager || rows.length === 0) return;

    const maxSerial = cases.reduce((acc, c) => Math.max(acc, c.serialNumber || 0), 0);
    const activeRes = effectiveResearchers.filter((r) => r.active !== false);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      let targetEmail = '';
      let targetName = '';
      if (assignMode === 'round_robin' && activeRes.length > 0) {
        const picked = activeRes[i % activeRes.length];
        targetEmail = picked.email;
        targetName = picked.name;
      } else if (assignMode && assignMode !== 'round_robin') {
        const found = effectiveResearchers.find((x) => x.email === assignMode);
        if (found) {
          targetEmail = found.email;
          targetName = found.name;
        }
      }
      const serial = maxSerial + i + 1;
      const caseId = `case_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`;
      const payload = excelRowToCasePayload(r, {
        ownerId: activeUser.uid,
        serialNumber: serial,
        assignedToEmail: targetEmail,
        assignedToName: targetName,
        spreadsheetId,
      });
      await setDoc(doc(db, 'cases', caseId), payload);
    }
    setSuccessBanner(`تم استيراد ${rows.length} حالة كاملة من ملف الإكسل وتوزيعها بنجاح.`);
  };

  const handleSendPdfToManager = async (params: {
    caseDoc: CaseDocument;
    category: CaseDocCategory;
    items: RequiredDocumentItem[];
    attachments: Record<string, LocalDocumentAttachment>;
    pdfBytes: Uint8Array;
    pageCount: number;
    fileName: string;
  }) => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error('يرجى تسجيل الدخول بحساب Google أولاً لإرسال ملف الـ PDF للمديرة.');
    }

    const { caseDoc, category, items, attachments, pdfBytes, pageCount, fileName } = params;
    const now = new Date().toISOString();
    const chunks = splitPdfBytesToBase64Chunks(pdfBytes);

    const prevChunkCount = pdfPackagesMap[caseDoc.id]?.chunkCount || 0;

    // 1) Upload binary chunks first so meta doc appears atomically only when complete
    for (let idx = 0; idx < chunks.length; idx++) {
      await setDoc(doc(db, 'casePdfPackages', caseDoc.id, 'chunks', String(idx)), {
        caseId: caseDoc.id,
        chunkIndex: idx,
        data: chunks[idx],
        updatedAt: now,
      });
    }

    // 1b) Remove any stale trailing chunks from a larger prior upload
    for (let idx = chunks.length; idx < prevChunkCount; idx++) {
      await deleteDoc(doc(db, 'casePdfPackages', caseDoc.id, 'chunks', String(idx))).catch(
        () => {}
      );
    }

    // 2) Commit metadata document in casePdfPackages/{caseId}
    const meta: CasePdfPackageMeta = {
      caseId: caseDoc.id,
      ownerId: caseDoc.ownerId,
      assignedToEmail: normalizeEmail(caseDoc.assignedToEmail),
      debtorName: (caseDoc.debtorName || 'حالة').slice(0, 160),
      caseCategory: category,
      fileName: fileName.slice(0, 220),
      pageCount,
      byteLength: pdfBytes.byteLength,
      chunkCount: chunks.length,
      requiredCount: items.length,
      checklistSummaryJson: JSON.stringify(
        items.map((it) => ({
          docKey: it.docKey,
          title: it.title,
          fileName: attachments[it.docKey]?.fileName || '',
        }))
      ).slice(0, 10000),
      sentByName: (
        activeUser.displayName ||
        activeUser.email ||
        'الباحث'
      ).slice(0, 120),
      sentAt: now,
      updatedAt: now,
    };

    await setDoc(doc(db, 'casePdfPackages', caseDoc.id), meta);

    // 3) Best-effort update contactStatus on the case to مكتملة للمراجعة
    try {
      await updateDoc(doc(db, 'cases', caseDoc.id), {
        contactStatus: 'مكتملة للمراجعة',
        contactedByName: (activeUser.displayName || activeUser.email || '').slice(0, 120),
        contactedAt: now,
        updatedAt: now,
      });
    } catch {
      // Non-fatal if case doc was read-only or modified concurrently
    }

    setSuccessBanner(
      `تم تجميع ملف الـ PDF المكتمل (${pageCount} صفحات) وإرساله إلى المديرة بنجاح.`
    );
  };

  const handleDownloadPdfPackage = async (meta: CasePdfPackageMeta) => {
    const indices = Array.from({ length: meta.chunkCount }, (_, i) => i);
    const snaps = await Promise.all(
      indices.map((idx) =>
        getDoc(doc(db, 'casePdfPackages', meta.caseId, 'chunks', String(idx)))
      )
    );
    const chunkStrings: string[] = [];
    for (let i = 0; i < snaps.length; i++) {
      const snap = snaps[i];
      if (!snap.exists()) {
        throw new Error(`جزء الملف رقم ${i + 1} غير موجود أو تعذر تحميله.`);
      }
      const d = snap.data() as { data?: string };
      chunkStrings.push(d.data || '');
    }

    const blob = reassembleChunksToPdfBlob(chunkStrings);
    const androidBridge = (
      window as unknown as {
        AndroidFiles?: { saveBase64File?: (b64: string, mime: string, name: string) => void };
      }
    ).AndroidFiles;

    if (androidBridge && typeof androidBridge.saveBase64File === 'function') {
      const b64 = chunkStrings.join('');
      androidBridge.saveBase64File(b64, 'application/pdf', meta.fileName);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = meta.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    setSuccessBanner(`تم تحميل ملف الـ PDF: ${meta.fileName}`);
  };

  const handleReassignCase = async (
    c: CaseDocument,
    email: string,
    name: string
  ) => {
    if (!isManager) return;
    const now = new Date().toISOString();
    const cleanEmail = normalizeEmail(email).slice(0, 160);
    try {
      await updateDoc(doc(db, 'cases', c.id), {
        assignedToEmail: cleanEmail,
        assignedToName: name.slice(0, 120),
        updatedAt: now,
      });
      if (pdfPackagesMap[c.id]) {
        await updateDoc(doc(db, 'casePdfPackages', c.id), {
          assignedToEmail: cleanEmail,
          updatedAt: now,
        });
      }
      setSuccessBanner(
        name
          ? `تم إسناد حالة "${c.debtorName}" إلى الباحث ${name}.`
          : `تم إلغاء إسناد حالة "${c.debtorName}".`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cases/${c.id}`);
    }
  };

  const handleConfirmPendingNavWithSave = async () => {
    const target = pendingNav;
    if (!target) return;
    const saved = await saveCurrentCase({ promptGoogleSheet: false, openNewAfter: false });
    if (!saved) return;
    setPendingNav(null);
    if (target.kind === 'new') {
      applyNewCaseImmediate();
      setSuccessBanner('تم حفظ التعديلات وفتح حالة جديدة.');
    } else {
      applyLoadCaseImmediate(target.caseDoc, target.targetTab);
    }
  };

  const handleConfirmPendingNavDiscard = () => {
    const target = pendingNav;
    setPendingNav(null);
    if (!target) return;
    if (target.kind === 'new') {
      applyNewCaseImmediate();
    } else {
      applyLoadCaseImmediate(target.caseDoc, target.targetTab);
    }
  };

  const executeConfirmedGoogleSheetSync = async () => {
    if (!pendingSync || !auth.currentUser) return;
    if (!navigator.onLine) {
      setErrorBanner('أنت الآن في وضع أوفلاين. يرجى الاتصال بالإنترنت لترحيل الصفوف إلى شيت المتطوعين.');
      return;
    }
    setSyncingSheet(true);
    setErrorBanner(null);

    const targetSheetId = isManager ? spreadsheetId : VOLUNTEER_SPREADSHEET_ID;
    const targetSheetTab = isManager ? sheetTabName : DEFAULT_SHEET_TAB;
    const targetSheetTitle = isManager ? spreadsheetTitle : DEFAULT_SPREADSHEET_TITLE;

    try {
      if (!hasValidAccessToken()) {
        const res = await signInWithGoogleForApp(true);
        if (!res.sheetsAccessToken) {
          throw new Error(
            'لم يتم منح صلاحية الكتابة على Google Sheets. يرجى إعادة المحاولة والموافقة على صلاحية الجداول.'
          );
        }
      }

      const rowsToAppend = pendingSync.caseDocs.map((c) => c.sheetRowValues);
      const { updatedRange } = await appendRowsToGoogleSheet(
        targetSheetId,
        rowsToAppend,
        targetSheetTab
      );

      const syncedAt = new Date().toISOString();
      for (const c of pendingSync.caseDocs) {
        const ref = doc(db, 'cases', c.id);
        try {
          await updateDoc(ref, {
            googleSheetSynced: true,
            googleSheetId: targetSheetId,
            googleSheetSyncedAt: syncedAt,
            updatedAt: syncedAt,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `cases/${c.id}`);
        }
      }

      setPendingSync(null);
      setSuccessBanner(
        `تم ترحيل ${rowsToAppend.length} صف بنجاح إلى شيت المتطوعين (${targetSheetTitle}) في النطاق ${updatedRange}.`
      );
      setActiveTab('sheet');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(
        msg.includes('NEEDS_GOOGLE_SHEETS_AUTH')
          ? 'يرجى الضغط على «دخول Google» لمنح صلاحية الكتابة في شيت المتطوعين ثم إعادة المحاولة.'
          : msg
      );
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleDeleteCase = async (c: CaseDocument) => {
    if (!isManager) return;
    if (!window.confirm(`هل تريد حذف سجل الغارم "${c.debtorName}" من السجل؟`)) return;
    try {
      const ref = doc(db, 'cases', c.id);
      if (navigator.onLine) {
        await deleteDoc(ref);
      } else {
        deleteDoc(ref).catch((err) => console.error('Offline delete error:', err));
      }
      if (editingCaseId === c.id) {
        applyNewCaseImmediate();
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `cases/${c.id}`);
      } catch (e) {
        setErrorBanner(e instanceof Error ? e.message : 'تعذر حذف السجل.');
      }
    }
  };

  const handleSaveSheetSettings = async (next: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetTabName: string;
  }) => {
    if (!isManager) return;
    setSpreadsheetId(next.spreadsheetId);
    setSpreadsheetTitle(next.spreadsheetTitle);
    setSheetTabName(next.sheetTabName);

    if (auth.currentUser) {
      const ref = doc(db, 'userSettings', auth.currentUser.uid);
      const settingsPayload = {
        ownerId: auth.currentUser.uid,
        spreadsheetId: next.spreadsheetId,
        spreadsheetTitle: next.spreadsheetTitle,
        sheetTabName: next.sheetTabName,
        updatedAt: new Date().toISOString(),
      };
      if (navigator.onLine) {
        try {
          await setDoc(ref, settingsPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `userSettings/${auth.currentUser.uid}`);
        }
      } else {
        setDoc(ref, settingsPayload).catch((err) =>
          console.error('Offline settings write error:', err)
        );
      }
    }
    setSuccessBanner('تم تحديث إعدادات شيت المتطوعين الأونلاين بنجاح.');
  };

  const handlePullRemoteSheet = async () => {
    if (!isManager) return;
    if (!navigator.onLine) {
      setErrorBanner('أنت الآن في وضع أوفلاين. يتطلب سحب الصفوف من الشيت الأونلاين وجود اتصال بالإنترنت.');
      return;
    }
    setLoadingRemote(true);
    setErrorBanner(null);
    try {
      if (!hasValidAccessToken()) {
        await signInWithGoogleForApp(true);
      }
      const rows = await readSheetDataRows(spreadsheetId, sheetTabName);
      setRemoteRows(rows);
      setSuccessBanner(`تمت قراءة ${rows.length} صف من شيت المتطوعين الأونلاين بنجاح.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'تعذر قراءة البيانات من الشيت الأونلاين.'
      );
    } finally {
      setLoadingRemote(false);
    }
  };

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="print-root-shell min-h-screen bg-slate-100 pb-16">
      {/* Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-xs backdrop-blur">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Title & Tabs */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                    منظومة استمارات وتفريغ الغارمين
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      isOnline
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {isOnline ? (
                      <>
                        <Wifi className="h-3 w-3" />
                        <span>متصل</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="h-3 w-3" />
                        <span>أوفلاين</span>
                      </>
                    )}
                  </span>
                  {user && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        isManager
                          ? 'bg-slate-900 text-white'
                          : 'bg-blue-100 text-blue-900'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>{getUserRoleLabel(user)}</span>
                    </span>
                  )}
                </div>

                <a
                  href={getSpreadsheetUrl(isManager ? spreadsheetId : VOLUNTEER_SPREADSHEET_ID)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                >
                  <span>
                    شيت المتطوعين الأونلاين:{' '}
                    {isManager ? spreadsheetTitle : DEFAULT_SPREADSHEET_TITLE}
                  </span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <nav className="flex flex-wrap items-center rounded-lg bg-slate-100 p-1 gap-1">
              {isManager && (
                <button
                  type="button"
                  onClick={() => setActiveTab('manager')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                    activeTab === 'manager'
                      ? 'bg-blue-800 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>لوحة المديرة</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('assigned')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'assigned'
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Inbox className="h-3.5 w-3.5" />
                <span>حالات من المديرة ({myAssignedCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('debtor')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'debtor'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>إستمارة الغارم</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('household')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'household'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>إستمارة الأسرة المعيشية</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('contact')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'contact'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>متابعة التواصل</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('documents')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'documents'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>الورق المطلوب</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sheet')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === 'sheet'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>
                  {isManager ? `شيت المتطوعين (${cases.length})` : `شيتي (${cases.length})`}
                </span>
              </button>
            </nav>
          </div>

          {/* Right Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={requestNavigateToNewCase}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>حالة جديدة</span>
            </button>

            <button
              type="button"
              onClick={triggerSingleSheetPrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              title="طباعة الاستمارة الحالية (كل صفحة على ورقة واحدة مع إظهار كامل النص)"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">طباعة</span>
            </button>

            {isManager && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
                title="إعدادات شيت المتطوعين الأونلاين"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveCaseAndPromptSheet}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? 'جارٍ الحفظ...'
                  : !isOnline
                  ? 'حفظ أوفلاين'
                  : isManager
                  ? 'حفظ وترحيل للمتطوعين'
                  : 'حفظ الحالة'}
              </span>
            </button>

            {!authLoading &&
              (user ? (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  <span className="text-xs font-bold text-slate-700 max-w-[130px] truncate">
                    {user.displayName || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => signOutApp()}
                    title="تسجيل الخروج"
                    className="text-slate-500 hover:text-rose-600"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <GoogleAuthorizeButton
                  onClick={() => handleSignIn(false)}
                  label="دخول Google"
                  compact
                />
              ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="print-main mx-auto max-w-[1360px] px-3 sm:px-5 pt-4 space-y-4">
        {/* Offline Mode Info Banner */}
        {!isOnline && (
          <div className="no-print mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-bold">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                الوضع الأوفلاين مفعّل — الحفظ التلقائي كل 10 ثوانٍ يعمل محلياً، وستتزامن جميع الحالات فور عودة الإنترنت.
              </span>
            </div>
          </div>
        )}

        {/* Pending Unsynced Cases Banner */}
        {isManager && isOnline && unsyncedCases.length > 0 && activeTab !== 'sheet' && (
          <div className="no-print mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-950">
            <span className="font-bold">
              توجد {unsyncedCases.length} حالة جديدة أو محدثة بانتظار الترحيل إلى شيت المتطوعين الأونلاين.
            </span>
            <button
              type="button"
              onClick={() =>
                setPendingSync({
                  caseDocs: unsyncedCases,
                  actionDescription: 'ترحيل جميع الحالات الجديدة والمحدثة إلى شيت المتطوعين',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-800"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>ترحيل الكل لشيت المتطوعين ({unsyncedCases.length})</span>
            </button>
          </div>
        )}

        {/* Alerts */}
        {errorBanner && (
          <div
            role="alert"
            className="no-print mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
              <span>{errorBanner}</span>
            </div>
            {(showOpenInBrowserLink || isEmbedded) && (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md bg-rose-700 px-3 py-1 text-xs font-bold text-white hover:bg-rose-800"
              >
                Open in Browser to Sign In
              </a>
            )}
          </div>
        )}

        {successBanner && (
          <div className="no-print mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>{successBanner}</span>
            </div>
            {isOnline && (
              <a
                href={getSpreadsheetUrl(isManager ? spreadsheetId : VOLUNTEER_SPREADSHEET_ID)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <span>فتح شيت المتطوعين</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Case Switcher & Navigation Bar (on form & contact tabs) */}
        {(activeTab === 'debtor' || activeTab === 'household' || activeTab === 'contact') && (
          <CaseNavigator
            cases={cases}
            activeCaseId={editingCaseId}
            currentSerial={nextSerialNumber}
            currentDebtorName={(debtorForm.name || householdForm.debtorFullName).trim()}
            isDirty={isDirty}
            isManager={isManager}
            autoSaving={autoSaving}
            lastAutoSaveAt={lastAutoSaveAt}
            isOnline={isOnline}
            onSelectCase={(c) => requestNavigateToCase(c)}
            onNewCase={requestNavigateToNewCase}
            onSaveAndNewCase={handleSaveAndNewCase}
            saving={saving}
          />
        )}

        {/* Compact Office/Sheet Extra Fields Bar */}
        {(activeTab === 'debtor' || activeTab === 'household') && (
          <div className="no-print mx-auto max-w-[1160px] rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="text-xs font-extrabold text-slate-800">
                بيانات إضافية لشيت تفريغ الغارمين (صف رقم #{nextSerialNumber})
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                باقي الأعمدة تُستخرج تلقائياً من الاستمارتين
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">مبلغ الدين (عمود K)</label>
                <input
                  type="text"
                  value={officeExtras.debtAmount}
                  onChange={(e) => {
                    setOfficeExtras((p) => ({ ...p, debtAmount: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="مثال: 25000"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">اسم الدائن (عمود L)</label>
                <input
                  type="text"
                  value={officeExtras.creditorName}
                  onChange={(e) => {
                    setOfficeExtras((p) => ({ ...p, creditorName: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="اسم الدائن / الجهة"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">موقف المطابقه (عمود M)</label>
                <input
                  type="text"
                  value={officeExtras.matchingStatus}
                  onChange={(e) => {
                    setOfficeExtras((p) => ({ ...p, matchingStatus: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="مطابق / غير مطابق"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">ملاحظات المكتب (عمود Y)</label>
                <input
                  type="text"
                  value={officeExtras.officeNotes}
                  onChange={(e) => {
                    setOfficeExtras((p) => ({ ...p, officeNotes: e.target.value }));
                    setIsDirty(true);
                  }}
                  placeholder="اختياري (يُؤخذ من رأي الباحث إن تُرك فارغاً)"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'manager' && isManager && (
          <ManagerDashboard
            cases={cases}
            researchers={effectiveResearchers}
            pdfPackagesMap={pdfPackagesMap}
            onAddResearcher={handleAddResearcher}
            onDeleteResearcher={handleDeleteResearcher}
            onCreateAssignedCase={handleCreateAssignedCase}
            onBulkImportCases={handleBulkImportCases}
            onImportExcelFileRows={handleImportExcelFileRows}
            onReassignCase={handleReassignCase}
            onOpenCase={requestNavigateToCase}
            onDownloadPdfPackage={handleDownloadPdfPackage}
            onRequestSyncCase={(c) =>
              setPendingSync({
                caseDocs: [c],
                actionDescription: 'ترحيل صف الحالة إلى شيت المتطوعين في Google Sheets',
              })
            }
            onRequestSyncAllUnsynced={() => {
              if (unsyncedCases.length > 0) {
                setPendingSync({
                  caseDocs: unsyncedCases,
                  actionDescription: 'ترحيل جميع الحالات غير المرحّلة إلى شيت المتطوعين',
                });
              }
            }}
            onOpenMasterSheet={() => setActiveTab('sheet')}
          />
        )}

        {activeTab === 'assigned' && (
          <AssignedCasesPage
            cases={cases}
            activeCaseId={editingCaseId}
            currentUserEmail={user?.email || ''}
            isManager={isManager}
            isSignedIn={Boolean(user)}
            onOpenCaseForm={(c) => requestNavigateToCase(c, 'debtor')}
            onOpenCaseContact={(c) => requestNavigateToCase(c, 'contact')}
            onOpenManagerDashboard={isManager ? () => setActiveTab('manager') : undefined}
          />
        )}

        {activeTab === 'debtor' && (
          <DebtorForm
            data={debtorForm}
            onChange={updateDebtorForm}
            onSyncShared={handleSyncFromDebtor}
          />
        )}

        {activeTab === 'household' && (
          <HouseholdForm
            data={householdForm}
            onChange={updateHouseholdForm}
            onSyncShared={handleSyncFromHousehold}
          />
        )}

        {activeTab === 'contact' && (
          <ContactStatusPage
            cases={cases}
            activeCaseId={editingCaseId}
            currentSerial={nextSerialNumber}
            currentDebtorName={(debtorForm.name || householdForm.debtorFullName).trim()}
            contactStatus={contactStatus}
            contactedByName={contactedByName}
            contactedAt={contactedAt}
            contactNotes={contactNotes}
            assignedToEmail={assignedToEmail}
            researchers={effectiveResearchers}
            isManager={isManager}
            saving={saving}
            onChangeContactStatus={handleChangeContactStatus}
            onChangeContactNotes={(notes) => {
              setContactNotes(notes);
              setIsDirty(true);
            }}
            onChangeAssignedResearcher={(em, nm) => {
              setAssignedToEmail(em);
              setAssignedToName(nm);
              setIsDirty(true);
            }}
            onSaveCurrentCase={() =>
              void saveCurrentCase({ promptGoogleSheet: false, openNewAfter: false })
            }
            onOpenCaseForm={(c) => requestNavigateToCase(c, 'debtor')}
            onQuickUpdateCaseStatus={handleQuickUpdateCaseStatus}
          />
        )}

        {activeTab === 'documents' && (
          <RequiredDocumentsPage
            activeCaseId={editingCaseId}
            cases={cases}
            currentSerial={nextSerialNumber}
            debtor={debtorForm}
            household={householdForm}
            extras={officeExtras}
            currentSheetRowValues={buildSheetRowValues(
              nextSerialNumber,
              debtorForm,
              householdForm,
              officeExtras
            ).map(
              (v, idx) =>
                v ||
                (editingCaseId
                  ? cases.find((c) => c.id === editingCaseId)?.sheetRowValues?.[idx] || ''
                  : '')
            )}
            isManager={isManager}
            userEmail={user?.email || ''}
            userDisplayName={user?.displayName || user?.email || ''}
            pdfPackagesMap={pdfPackagesMap}
            onSelectCase={(c) => requestNavigateToCase(c, 'documents')}
            onSendPdfToManager={handleSendPdfToManager}
            onDownloadPdfPackage={handleDownloadPdfPackage}
          />
        )}

        {activeTab === 'sheet' && (
          <DischargeSheetView
            cases={cases}
            activeCaseId={editingCaseId}
            isManager={isManager}
            spreadsheetId={isManager ? spreadsheetId : VOLUNTEER_SPREADSHEET_ID}
            spreadsheetTitle={isManager ? spreadsheetTitle : DEFAULT_SPREADSHEET_TITLE}
            remoteRows={remoteRows}
            loadingRemote={loadingRemote}
            onSelectCase={requestNavigateToCase}
            onDeleteCase={handleDeleteCase}
            onRequestSyncSingle={(c) =>
              setPendingSync({
                caseDocs: [c],
                actionDescription: 'ترحيل صف الحالة المحددة إلى شيت المتطوعين',
              })
            }
            onRequestSyncAllUnsynced={() => {
              if (unsyncedCases.length > 0) {
                setPendingSync({
                  caseDocs: unsyncedCases,
                  actionDescription: 'ترحيل جميع الحالات غير المرحّلة إلى شيت المتطوعين',
                });
              }
            }}
            onPullFromGoogleSheet={handlePullRemoteSheet}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {/* Bottom Sticky Submit Bar on Form Tabs */}
        {(activeTab === 'debtor' || activeTab === 'household') && (
          <div className="no-print mx-auto max-w-[1160px] flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-600">
              <span className="font-bold text-slate-900">معاينة سريعة للصف: </span>
              <span>الغارم: </span>
              <strong className="text-slate-900">{liveSheetRowPreview[2] || '—'}</strong>
              <span className="mx-2">|</span>
              <span>إجمالي الدخل: </span>
              <strong className="text-emerald-700">{liveSheetRowPreview[20] || '0'}</strong>
              <span className="mx-2">|</span>
              <span>إجمالي الإنفاق: </span>
              <strong className="text-rose-700">{liveSheetRowPreview[21] || '0'}</strong>
              <span className="mx-2">|</span>
              <span>الاستحقاق: </span>
              <strong className="text-slate-900">{liveSheetRowPreview[22] || '—'}</strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveTab(activeTab === 'debtor' ? 'household' : 'debtor')
                }
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                {activeTab === 'debtor'
                  ? 'الانتقال إلى إستمارة الأسرة المعيشية ←'
                  : '→ العودة إلى إستمارة الغارم'}
              </button>
              <button
                type="button"
                onClick={handleSaveAndNewCase}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>حفظ وحالة جديدة</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCaseAndPromptSheet}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {saving
                    ? 'جارٍ الحفظ...'
                    : !isOnline
                    ? 'حفظ الحالة أوفلاين'
                    : isManager
                    ? 'حفظ وترحيل لشيت المتطوعين'
                    : 'حفظ الحالة'}
                </span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Unsaved Changes Prompt when switching between cases */}
      {pendingNav && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-nav-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl p-5 space-y-4">
            <h2 id="unsaved-nav-title" className="text-base font-extrabold text-slate-900">
              توجد تعديلات غير محفوظة على الحالة الحالية
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              هل تريد حفظ الحالة الحالية قبل الانتقال إلى{' '}
              <strong>
                {pendingNav.kind === 'new'
                  ? 'حالة جديدة'
                  : `حالة #${pendingNav.caseDoc.serialNumber} (${pendingNav.caseDoc.debtorName || 'بدون اسم'})`}
              </strong>
              ؟
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPendingNav(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingNavDiscard}
                className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                الانتقال بدون حفظ
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingNavWithSave}
                disabled={saving}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? 'جارٍ الحفظ...' : 'حفظ والانتقال'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal required before writing to Google Sheets */}
      <ConfirmModal
        open={Boolean(pendingSync)}
        title="تأكيد الترحيل إلى شيت المتطوعين الأونلاين"
        actionDescription={pendingSync?.actionDescription || ''}
        targetName={`${isManager ? spreadsheetTitle : DEFAULT_SPREADSHEET_TITLE} (${
          isManager ? sheetTabName : DEFAULT_SHEET_TAB
        })`}
        itemCountLabel={`${pendingSync?.caseDocs.length || 0} صف (26 عمود من A إلى Z)`}
        previewItems={
          pendingSync?.caseDocs.length === 1
            ? [
                { label: 'اسم الغارم', value: pendingSync.caseDocs[0].sheetRowValues[2] },
                { label: 'الرقم القومي', value: pendingSync.caseDocs[0].sheetRowValues[3] },
                { label: 'الباحث', value: pendingSync.caseDocs[0].assignedToName || '—' },
                { label: 'موقف التواصل', value: pendingSync.caseDocs[0].contactStatus || 'جديدة' },
                { label: 'موقف الاستحقاق', value: pendingSync.caseDocs[0].sheetRowValues[22] },
                { label: 'إجمالي الدخل', value: pendingSync.caseDocs[0].sheetRowValues[20] },
              ]
            : []
        }
        busy={syncingSheet}
        onConfirm={executeConfirmedGoogleSheetSync}
        onCancel={() => setPendingSync(null)}
      />

      {/* Online Sheet Settings Modal (Admin only) */}
      {isManager && (
        <SheetSettingsModal
          open={settingsOpen}
          spreadsheetId={spreadsheetId}
          spreadsheetTitle={spreadsheetTitle}
          sheetTabName={sheetTabName}
          onSave={handleSaveSheetSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
