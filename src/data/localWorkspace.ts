import {
  ActivityLog,
  AppNotification,
  Client,
  CommunicationLog,
  ComplianceTask,
  CrossDocumentComparison,
  DocumentRecord,
  DocumentRequest,
  Employee,
  FinancialAnomaly,
  FinancialSummaryRecord,
  FirmSettings,
  RolePermission,
  ScheduledReminder,
  StaffTask,
  ValidationIssue,
} from '../types';
import { DEFAULT_FIRM_SETTINGS, DEFAULT_PERMISSIONS } from './practiceDefaults';

export const LOCAL_MODE_FLAG_KEY = 'finsight_local_workspace_enabled';
export const LOCAL_WORKSPACE_DATA_KEY = 'finsight_local_workspace_v1';

export interface LocalWorkspaceSnapshot {
  clients: Client[];
  documents: DocumentRecord[];
  complianceTasks: ComplianceTask[];
  staffTasks: StaffTask[];
  docRequests: DocumentRequest[];
  notifications: AppNotification[];
  reminders: ScheduledReminder[];
  communications: CommunicationLog[];
  validationIssues: ValidationIssue[];
  crossComparisons: CrossDocumentComparison[];
  financialRecords: FinancialSummaryRecord[];
  anomalies: FinancialAnomaly[];
  activities: ActivityLog[];
  employees: Employee[];
  permissions: RolePermission[];
  settings: FirmSettings;
}

export function buildInitialLocalWorkspace(): LocalWorkspaceSnapshot {
  const today = new Date().toISOString().slice(0, 10);
  const plus3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const plus6 = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
  const currentMonth = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const nowStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const employees: Employee[] = [
    {
      id: 'emp-local-1',
      name: 'CA Arya Jaiswal',
      role: 'Partner',
      email: 'arya@aycompany.in',
      phone: '+91 98290 11223',
      department: 'Practice Management',
      active: true,
      avatarInitials: 'AJ',
    },
    {
      id: 'emp-local-2',
      name: 'Rohan Sharma',
      role: 'Senior CA',
      email: 'rohan@aycompany.in',
      phone: '+91 98290 44556',
      department: 'GST & Indirect Tax',
      active: true,
      avatarInitials: 'RS',
    },
    {
      id: 'emp-local-3',
      name: 'Priya Mehta',
      role: 'Audit Executive',
      email: 'priya@aycompany.in',
      phone: '+91 98290 77889',
      department: 'Statutory Audit & ITR',
      active: true,
      avatarInitials: 'PM',
    },
  ];

  const clients: Client[] = [
    {
      id: 'cli-local-1',
      clientCode: 'AYC-101',
      name: 'ABC Private Limited',
      type: 'Private Limited',
      dobOrIncDate: '2018-04-12',
      email: 'accounts@abcprivatelimited.in',
      phone: '+91 98291 10022',
      address: 'Plot 42, Sitapura Industrial Area, Tonk Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      pinCode: '302022',
      pan: 'AABCA0001D',
      gstin: '08AABCA0001D1Z5',
      tan: 'JPRA00121B',
      financialYear: 'FY 2026-27',
      services: ['GST Filing', 'Statutory Audit', 'ROC Filing', 'Income Tax Return', 'TDS Compliance'],
      assignedEmployeeId: 'emp-local-2',
      onboardingDate: today,
      notes: 'Primary B2B manufacturing client in Sitapura Industrial Area.',
      status: 'Active',
      requiredCategories: [
        'PAN Card',
        'GST Registration Certificate',
        'Bank Statements',
        'Sales Invoices',
        'Purchase Invoices',
        'TDS Certificates',
      ],
    },
    {
      id: 'cli-local-2',
      clientCode: 'AYC-102',
      name: 'Greenfield Agro Industries LLP',
      type: 'LLP',
      dobOrIncDate: '2020-09-18',
      email: 'finance@greenfieldagro.in',
      phone: '+91 98281 55440',
      address: 'G-19, RIICO Agro Food Park',
      city: 'Kota',
      state: 'Rajasthan',
      pinCode: '324005',
      pan: 'AAKFG4120M',
      gstin: '08AAKFG4120M1Z9',
      financialYear: 'FY 2026-27',
      services: ['GST Filing', 'ROC Compliance', 'Income Tax Return'],
      assignedEmployeeId: 'emp-local-3',
      onboardingDate: today,
      notes: 'Requires monthly GSTR-1 / GSTR-3B reconciliation and bank statement verification.',
      status: 'Active',
      requiredCategories: [
        'PAN Card',
        'GST Registration Certificate',
        'Bank Statements',
        'Sales Invoices',
        'Purchase Invoices',
      ],
    },
  ];

  const documents: DocumentRecord[] = [
    {
      id: 'doc-local-1',
      name: 'Sample_1_B2B_Tax_Invoice_Jaipur_Steel.png',
      fileType: 'PNG',
      fileSize: '141 KB',
      clientId: 'cli-local-1',
      category: 'Purchase Invoices',
      financialYear: 'FY 2026-27',
      uploadedBy: 'Rohan Sharma',
      uploadedByRole: 'Staff',
      uploadDate: today,
      status: 'Verified',
      previewSummary: 'Jaipur Precision Steels Pvt Ltd invoice JPS/26-27/0842 (Taxable ₹1,85,000 + CGST/SGST ₹33,300 = ₹2,18,300).',
      extractedMetrics: {
        taxableValue: 185000,
        gstAmount: 33300,
        totalAmount: 218300,
        period: currentMonth,
      },
      comments: [],
      history: [{ id: 'h-1', action: 'Verified by Senior CA', actor: 'Rohan Sharma', timestamp: nowStr }],
    },
  ];

  const financialRecords: FinancialSummaryRecord[] = [
    {
      id: 'fin-local-1',
      clientId: 'cli-local-1',
      financialYear: 'FY 2026-27',
      month: currentMonth,
      sourceType: 'Finalized Accounting Record',
      revenue: 540000,
      expenses: 0,
      taxableValue: 540000,
      cgst: 48600,
      sgst: 48600,
      igst: 0,
      invoiceCount: 4,
    },
    {
      id: 'fin-local-2',
      clientId: 'cli-local-1',
      financialYear: 'FY 2026-27',
      month: currentMonth,
      sourceType: 'Document-Extracted (Provisional)',
      revenue: 0,
      expenses: 185000,
      taxableValue: 185000,
      cgst: 16650,
      sgst: 16650,
      igst: 0,
      invoiceCount: 1,
    },
  ];

  const complianceTasks: ComplianceTask[] = [
    {
      id: 'cmp-local-1',
      title: `GSTR-3B Monthly Return — ${currentMonth}`,
      clientId: 'cli-local-1',
      type: 'GSTR-3B',
      financialYear: 'FY 2026-27',
      dueDate: plus3,
      assignedEmployeeId: 'emp-local-2',
      status: 'In Progress',
      priority: 'High',
      description: 'Reconcile GSTR-2B ITC before offset and cash ledger challan payment.',
      requiredDocuments: ['Sales Invoices', 'Purchase Invoices', 'Bank Statements'],
      reminderDaysBefore: 3,
      internalNotes: 'Inward steel supply JPS/26-27/0842 verified.',
      progressHistory: [{ id: 'ph-1', note: 'ITC working initiated', date: today, actor: 'Rohan Sharma' }],
    },
    {
      id: 'cmp-local-2',
      title: `GSTR-1 Outward Return — ${currentMonth}`,
      clientId: 'cli-local-2',
      type: 'GSTR-1',
      financialYear: 'FY 2026-27',
      dueDate: plus6,
      assignedEmployeeId: 'emp-local-3',
      status: 'Awaiting Documents',
      priority: 'Medium',
      description: 'Upload B2B outward sales register and HSN summary.',
      requiredDocuments: ['Sales Invoices'],
      reminderDaysBefore: 3,
      internalNotes: '',
      progressHistory: [{ id: 'ph-2', note: 'Pending client sales register', date: today, actor: 'Priya Mehta' }],
    },
  ];

  const staffTasks: StaffTask[] = [
    {
      id: 'tsk-local-1',
      title: 'Reconcile GSTR-2B Input Tax Credit for ABC Private Limited',
      description: 'Verify vendor GSTIN Luhn checksums and Section 17(5) eligibility.',
      clientId: 'cli-local-1',
      assignedEmployeeId: 'emp-local-2',
      createdBy: 'CA Arya Jaiswal',
      priority: 'High',
      startDate: today,
      dueDate: plus3,
      status: 'In Progress',
      attachments: ['Sample_1_B2B_Tax_Invoice_Jaipur_Steel.png'],
      comments: [],
      timeline: [{ id: 'tl-1', event: 'Assigned for GST audit verification', actor: 'CA Arya Jaiswal', timestamp: nowStr }],
    },
  ];

  const reminders: ScheduledReminder[] = [
    {
      id: 'rem-local-1',
      title: 'Pending Bank Statement & Sales Register Follow-up',
      clientId: 'cli-local-2',
      reminderType: 'Document Follow-up',
      channel: 'WhatsApp (Simulated)',
      scheduledFor: `${today} 10:30`,
      status: 'Scheduled',
      message: `Dear Greenfield Agro Industries LLP, please share your Bank Statement and Sales Invoices for ${currentMonth} for timely GSTR-1 & GSTR-3B filing. — A Y & COMPANY`,
      createdBy: 'CA Arya Jaiswal',
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'ntf-local-1',
      title: 'Local Workspace Active',
      message: 'FinSight is running in Local Practice Workspace mode with real-time Tesseract OCR, Batch Register, Live GSTR-3B & Copilot.',
      type: 'system',
      read: false,
      timestamp: nowStr,
      linkSection: 'scanner',
    },
  ];

  return {
    clients,
    documents,
    complianceTasks,
    staffTasks,
    docRequests: [],
    notifications,
    reminders,
    communications: [],
    validationIssues: [],
    crossComparisons: [],
    financialRecords,
    anomalies: [],
    activities: [
      {
        id: 'act-local-1',
        clientId: 'cli-local-1',
        actor: 'CA Arya Jaiswal',
        action: 'initialized local practice workspace',
        target: 'A Y & COMPANY',
        timestamp: nowStr,
        section: 'dashboard',
      },
    ],
    employees,
    permissions: DEFAULT_PERMISSIONS,
    settings: DEFAULT_FIRM_SETTINGS,
  };
}

export function loadLocalWorkspace(): LocalWorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceSnapshot>;
      if (parsed && Array.isArray(parsed.clients) && Array.isArray(parsed.employees)) {
        const defaults = buildInitialLocalWorkspace();
        return {
          ...defaults,
          ...parsed,
          settings: parsed.settings || defaults.settings,
          permissions: parsed.permissions || defaults.permissions,
        };
      }
    }
  } catch {
    // ignore storage parse failure and use initial seed
  }
  const initial = buildInitialLocalWorkspace();
  saveLocalWorkspace(initial);
  return initial;
}

export function saveLocalWorkspace(snapshot: LocalWorkspaceSnapshot): void {
  try {
    localStorage.setItem(LOCAL_WORKSPACE_DATA_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors cleanly
  }
}
