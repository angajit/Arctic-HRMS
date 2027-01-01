/* ===== Arctic HRMS — Multi-Tenant State, Defaults & Cloud Sync Adapter ===== */
'use strict';

const STORE_KEY = 'arctic_hrms_v2';
const SESS_KEY = 'arctic_hrms_sess_v2';
const THEME_KEY = 'arctic_hrms_theme';

let DB = null;
let SESS = null; // { type: 'sa'|'user'|'emp', id, companyId, viewingCompanyId? }

function defaultRolePerms(role) {
  const allFalse = Object.fromEntries(GRANULAR_PERMS.map(([k]) => [k, false]));
  if (role === 'Company Admin') return { ...Object.fromEntries(GRANULAR_PERMS.map(([k]) => [k, true])), manageLoans: false, recommendLoan: false };
  if (role === 'HR Admin') {
    return {
      ...allFalse,
      manageOnboard: true, viewEmp: true, editEmp: true, viewOrg: true, editOrg: true, manageDocs: true,
      viewAtt: true, editAtt: true, manageShifts: true, manageHolidays: true,
      approveLv: true, adjustLv: true, manageLvPolicy: true, approveReg: true, manageTasks: true,
      managePerf: true, manageLms: true, approveExp: true,
      viewSal: true, editPayroll: true,
      manageAssets: true, manageExits: true,
      resolveTix: true, postAnn: true, viewReports: true, manageUsers: true,
      editCompany: true, viewAudit: true
    };
  }
  if (role === 'Finance / Payroll Admin') {
    return {
      ...allFalse,
      viewEmp: true, viewOrg: true, viewAtt: true,
      approveExp: true, manageLoans: true, viewSal: true, editPayroll: true,
      approvePayroll: true, disbursePayroll: true, manageExits: true,
      resolveTix: true, viewReports: true, viewAudit: true
    };
  }
  if (role === 'Upper Authority') {
    return {
      ...allFalse,
      viewEmp: true, viewOrg: true, viewAtt: true, manageDocs: true,
      approveLv: true, approveReg: true, manageTasks: true, managePerf: true, manageLms: true, approveExp: true,
      manageExits: true,
      viewSal: true, approvePayroll: true, resolveTix: true,
      postAnn: true, viewReports: true
    };
  }
  if (role === 'General Manager') {
    return {
      ...allFalse,
      viewEmp: true, editEmp: true, viewOrg: true,
      viewAtt: true, editAtt: true, manageShifts: true,
      approveLv: true, approveReg: true, manageTasks: true, managePerf: true, manageLms: true, approveExp: true,
      viewSal: true, resolveTix: true, postAnn: true, viewReports: true
    };
  }
  if (role === 'Manager') {
    return {
      ...allFalse,
      viewEmp: true, viewOrg: true, viewAtt: true,
      approveLv: true, approveReg: true, manageTasks: true, managePerf: true, approveExp: true, resolveTix: true
    };
  }
  return allFalse;
}

function minPwLen() {
  return Math.max(6, Math.min(20, Number(DB?.platform?.settings?.minPasswordLength) || 8));
}

function defaultLoanGradeRules() {
  return [
    { id: 'lr_l1', code: 'L1', post: 'Executive / Junior Staff / Associate', minGross: 0, maxGross: 20000, maxGrossMultiple: 2, maxSanctionPct: 75, maxTenureMonths: 12, maxEmiPct: 35, minServiceMonths: 6 },
    { id: 'lr_l2', code: 'L2', post: 'Senior Executive / Officer', minGross: 20001, maxGross: 35000, maxGrossMultiple: 2.5, maxSanctionPct: 80, maxTenureMonths: 18, maxEmiPct: 35, minServiceMonths: 6 },
    { id: 'lr_l3', code: 'L3', post: 'Supervisor / Team Lead / Coordinator', minGross: 35001, maxGross: 60000, maxGrossMultiple: 3, maxSanctionPct: 85, maxTenureMonths: 24, maxEmiPct: 40, minServiceMonths: 6 },
    { id: 'lr_l4', code: 'L4', post: 'Manager / Senior Manager', minGross: 60001, maxGross: 100000, maxGrossMultiple: 4, maxSanctionPct: 85, maxTenureMonths: 36, maxEmiPct: 40, minServiceMonths: 6 },
    { id: 'lr_l5', code: 'L5', post: 'General Manager / HOD / Upper Authority', minGross: 100001, maxGross: 99999999, maxGrossMultiple: 5, maxSanctionPct: 90, maxTenureMonths: 48, maxEmiPct: 45, minServiceMonths: 6 }
  ];
}

function defaultLoanConfig() {
  return {
    enabled: true,
    defaultInterestPct: 0,
    maxTenureMonths: 48,
    maxSalaryMultiple: 5,
    maxEmiPctOfNet: 40,
    minServiceMonths: 6,
    blockProbation: true,
    gradeRules: defaultLoanGradeRules(),
    preRejectReasons: [
      'Provisional / Probation period — below 6 months minimum service',
      'Requested amount exceeds post / pay scale sanctioned limit',
      'Proposed EMI exceeds safe salary deduction limit',
      'High absenteeism or recent LOP days observed',
      'Existing active loan / pending recovery balance',
      'Incomplete purpose or supporting justification',
      'Monthly loan disbursement budget exhausted'
    ]
  };
}

function defaultApprovalsConfig() {
  return {
    leave: { levels: ['mgr', 'gm'], allowSkipMissing: true, requireRemarksOnReject: true },
    regularization: { levels: ['mgr', 'gm'], allowSkipMissing: true, requireRemarksOnReject: true },
    shiftChange: { levels: ['mgr', 'gm', 'hr'], allowSkipMissing: true, requireRemarksOnReject: true },
    expense: { levels: ['mgr', 'gm', 'fin'], allowSkipMissing: true, requireRemarksOnReject: true },
    loan: { levels: ['fin'], allowSkipMissing: true, requireRemarksOnReject: true },
    payroll: { levels: ['fin', 'upper'], allowSkipMissing: true, requireRemarksOnReject: true },
    salaryRevision: { levels: ['hr', 'upper'], allowSkipMissing: true, requireRemarksOnReject: true }
  };
}

function defaultShifts() {
  return [
    { id: uid('sh'), code: 'GEN', name: 'General Shift', start: '09:30', end: '18:30', grace: 15, breakMin: 60, fullDayHrs: 8, halfDayHrs: 4, wo: [0], color: '#2563EB', active: true },
    { id: uid('sh'), code: 'MOR', name: 'Morning Shift', start: '06:00', end: '14:30', grace: 10, breakMin: 30, fullDayHrs: 8, halfDayHrs: 4, wo: [0], color: '#059669', active: true },
    { id: uid('sh'), code: 'EVE', name: 'Evening Shift', start: '14:00', end: '22:30', grace: 15, breakMin: 30, fullDayHrs: 8, halfDayHrs: 4, wo: [0], color: '#D97706', active: true },
    { id: uid('sh'), code: 'NGT', name: 'Night Shift', start: '22:00', end: '06:30', grace: 15, breakMin: 30, fullDayHrs: 8, halfDayHrs: 4, wo: [0], color: '#7C3AED', active: true }
  ];
}

function defaultLeavePolicies() {
  return [
    { id: uid('lp'), code: 'CL', name: 'Casual Leave', quota: 12, monthlyAccrual: 1, carryForward: 0, paid: true, requiresApproval: true, maxConsec: 5, color: '#2563EB', active: true },
    { id: uid('lp'), code: 'SL', name: 'Sick Leave', quota: 8, monthlyAccrual: 0.67, carryForward: 6, paid: true, requiresApproval: true, maxConsec: 7, color: '#D97706', active: true },
    { id: uid('lp'), code: 'EL', name: 'Earned / Privilege Leave', quota: 15, monthlyAccrual: 1.25, carryForward: 30, paid: true, requiresApproval: true, maxConsec: 15, color: '#059669', active: true },
    { id: uid('lp'), code: 'LOP', name: 'Loss of Pay (Unpaid)', quota: 0, monthlyAccrual: 0, carryForward: 0, paid: false, requiresApproval: true, maxConsec: 60, color: '#DC2626', active: true }
  ];
}

function createEmptyCompany(overrides = {}) {
  const name = (overrides.name || 'New Company').trim();
  const prefix = (overrides.prefix || name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'E');
  const domain = (overrides.domain || (slugify(name).slice(0, 18) || 'company') + '.com').toLowerCase();
  const year = new Date().getFullYear();
  return {
    id: uid('co'),
    code: prefix + '-' + String(Math.floor(100 + Math.random() * 900)),
    prefix,
    domain,
    name,
    legal: overrides.legal || name,
    industry: overrides.industry || '',
    email: overrides.email || '',
    phone: overrides.phone || '',
    mobile: overrides.mobile || '',
    website: overrides.website || '',
    addr: overrides.addr || '',
    city: overrides.city || '',
    state: overrides.state || '',
    pin: overrides.pin || '',
    country: overrides.country || 'India',
    gstin: (overrides.gstin || '').toUpperCase(),
    cin: (overrides.cin || '').toUpperCase(),
    pan: (overrides.pan || '').toUpperCase(),
    tan: (overrides.tan || '').toUpperCase(),
    pfCode: overrides.pfCode || '',
    esicCode: overrides.esicCode || '',
    logo: overrides.logo || '',
    watermarkImg: overrides.watermarkImg || '',
    signatureImg: overrides.signatureImg || '',
    status: overrides.status || 'Active',
    createdAt: todayLocal(),
    empSeq: 0,
    assetSeq: 0,
    letterSeq: 0,
    modules: { ...DEFAULT_MODULES_ON, ...(overrides.modules || {}) },
    settings: {
      defaultPw: overrides.defaultPw || (DB?.platform?.defaultPassword || DEFAULT_TEMP_PW),
      forcePwChange: overrides.forcePwChange !== undefined ? overrides.forcePwChange : true,
      idPattern: '{PREFIX}{SEQ}',
      currency: 'INR',
      fyStart: '04',
      ...(DB?.platform?.templates?.payroll || {
        pfRate: 12, pfErRate: 12, pfCap: 15000, pfApplyCap: true,
        esicEmpRate: 0.75, esicErRate: 3.25, esicThreshold: 21000,
        ptDefault: 200, ptThreshold: 15000, payDayOfMonth: 1
      }),
      autoLopFromAtt: true,
      overtimeMultiplier: 1.5,
      attMode: 'biometric_with_manual',
      biometricDeviceNote: 'If attendance is not recorded on the office biometric device, use Manual Punch or Bulk Manual Entry (From Date to To Date).',
      bgWatermark: false,
      docWatermark: true,
      watermarkOpacity: 6,
      ...(overrides.settings || {})
    },
    approvals: defaultApprovalsConfig(),
    rolesConfig: Object.fromEntries(ROLES.map(r => [r, defaultRolePerms(r)])),
    depts: overrides.depts || [],
    shifts: overrides.shifts || (DB?.platform?.templates?.shifts?.length ? DB.platform.templates.shifts.map(s => ({ ...s, id: uid('sh') })) : defaultShifts()),
    roster: {},
    holidays: overrides.holidays || (DB?.platform?.templates?.holidays ? DB.platform.templates.holidays.map(h => ({ ...h, id: uid('hol') })) : []),
    leavePolicies: overrides.leavePolicies || (DB?.platform?.templates?.leavePolicies?.length ? DB.platform.templates.leavePolicies.map(p => ({ ...p, id: uid('lp') })) : defaultLeavePolicies()),
    leaveAccrualRuns: {},
    users: [],
    emps: [],
    att: {},
    regularizations: [],
    shiftRequests: [],
    leaves: [],
    balances: {},
    expenses: [],
    loans: [],
    loanConfig: defaultLoanConfig(),
    policies: [],
    documents: [],
    issuedLetters: [],
    issuedIdCards: [],
    assets: [],
    assetRequests: [],
    reviewCycles: [],
    goals: [],
    appraisals: [],
    separations: [],
    candidates: [],
    branches: [],
    grades: [],
    lifecycleEvents: [],
    compOffs: [],
    tasks: [],
    timesheets: [],
    courses: [],
    enrollments: [],
    taxDeclarations: [],
    suggestions: [],
    expensePolicy: { kmRate: 8, gradeLimits: {} },
    gratuityConfig: { enabled: true, divisor: 26, daysPerYear: 15, minYears: 5 },
    payrollRuns: {},
    salaryRevisions: [],
    tickets: [],
    announcements: [],
    audit: [],
    subscription: overrides.subscription || {
      planId: 'plan_growth',
      status: 'Active',
      billingCycle: 'Monthly',
      renewalDate: shiftM(monthLocal(), 1) + '-01',
      maxEmployees: 100,
      maxAdmins: 10,
      notes: ''
    }
  };
}

function defaultPlans() {
  return [
    {
      id: 'plan_starter', code: 'STR', name: 'Starter', priceMonthly: 1999,
      maxEmployees: 25, maxAdmins: 3, desc: 'Essential HR, attendance, shifts & leave management for small teams.',
      modules: { dash: true, onboard: false, emp: true, org: true, docs: true, att: true, shifts: true, lv: true, tasks: true, appr: true, perf: false, lms: false, pay: false, exp: false, loans: false, assets: false, exit: false, desk: true, rep: true, usr: true, co: true, log: true }
    },
    {
      id: 'plan_growth', code: 'GRW', name: 'Growth', priceMonthly: 4999,
      maxEmployees: 100, maxAdmins: 10, desc: 'Complete HR suite including editable payroll, A4 payslips & expenses.',
      modules: { ...DEFAULT_MODULES_ON }
    },
    {
      id: 'plan_enterprise', code: 'ENT', name: 'Enterprise', priceMonthly: 9999,
      maxEmployees: 1000, maxAdmins: 50, desc: 'Unlimited scale, full modules, multi-level governance & priority support.',
      modules: { ...DEFAULT_MODULES_ON }
    }
  ];
}

function defaultPlatformTemplates() {
  const year = new Date().getFullYear();
  return {
    shifts: defaultShifts(),
    leavePolicies: defaultLeavePolicies(),
    holidays: [
      { id: uid('hol'), date: `${year}-01-26`, name: 'Republic Day', type: 'National', optional: false },
      { id: uid('hol'), date: `${year}-08-15`, name: 'Independence Day', type: 'National', optional: false },
      { id: uid('hol'), date: `${year}-10-02`, name: 'Gandhi Jayanti', type: 'National', optional: false },
      { id: uid('hol'), date: `${year}-12-25`, name: 'Christmas Day', type: 'Festival', optional: false }
    ],
    payroll: {
      pfRate: 12, pfErRate: 12, pfCap: 15000, pfApplyCap: true,
      esicEmpRate: 0.75, esicErRate: 3.25, esicThreshold: 21000,
      ptDefault: 200, ptThreshold: 15000, payDayOfMonth: 1
    }
  };
}

function defaultPlatformSettings() {
  return {
    supportEmail: 'support@arctichrms.portal',
    footerText: 'Protected access · Activity is logged for security',
    minPasswordLength: 8,
    sessionTimeoutMin: 480,
    maintenanceMode: false,
    maintenanceMsg: 'Scheduled maintenance is in progress. Only Platform Super Admins may make changes.',
    enforceSeatLimits: false,
    allowCompanyLogoUpload: true
  };
}

function createFreshDB() {
  return {
    version: 2,
    platform: {
      name: 'Arctic HRMS',
      tagline: 'Workforce & Payroll Platform',
      defaultPassword: DEFAULT_TEMP_PW,
      forceFirstLoginPwChange: true,
      settings: defaultPlatformSettings(),
      plans: defaultPlans(),
      broadcasts: [],
      templates: defaultPlatformTemplates(),
      cloudConfig: {
        provider: 'none', // 'none' | 'firestore' | 'supabase' | 'custom_rest'
        url: '',
        projectId: '',
        apiKey: '',
        collection: 'arctic_hrms',
        autoSync: false,
        lastSync: null
      },
      // Super Admin account — no employees ever belong to Arctic itself.
      superAdmins: [
        {
          id: '6002299445',
          name: 'Platform Super Admin',
          email: 'superadmin@arctichrms.portal',
          pwHash: hashPw('@Ngajit12345'),
          isDefaultCredential: true,
          banned: false,
          lastLogin: '',
          createdAt: todayLocal()
        }
      ],
      defaultModules: { ...DEFAULT_MODULES_ON },
      audit: [
        { id: uid('au'), t: nowStamp(), by: 'System', role: 'Platform', action: 'Platform Initialised', detail: 'Arctic HRMS portal ready to onboard client organizations.' }
      ]
    },
    // Strictly EMPTY on fresh launch — employees belong only to onboarded client companies.
    companies: []
  };
}

function ensureDB() {
  if (!DB || typeof DB !== 'object' || DB.version !== 2) {
    DB = createFreshDB();
  }
  DB.platform = DB.platform || createFreshDB().platform;
  DB.platform.settings = { ...defaultPlatformSettings(), ...(DB.platform.settings || {}) };
  DB.platform.plans = Array.isArray(DB.platform.plans) && DB.platform.plans.length ? DB.platform.plans : defaultPlans();
  DB.platform.broadcasts = Array.isArray(DB.platform.broadcasts) ? DB.platform.broadcasts : [];
  const defTpl = defaultPlatformTemplates();
  DB.platform.templates = {
    shifts: (DB.platform.templates?.shifts?.length ? DB.platform.templates.shifts : defTpl.shifts),
    leavePolicies: (DB.platform.templates?.leavePolicies?.length ? DB.platform.templates.leavePolicies : defTpl.leavePolicies),
    holidays: Array.isArray(DB.platform.templates?.holidays) ? DB.platform.templates.holidays : defTpl.holidays,
    payroll: { ...defTpl.payroll, ...(DB.platform.templates?.payroll || {}) }
  };
  DB.platform.superAdmins = Array.isArray(DB.platform.superAdmins) && DB.platform.superAdmins.length
    ? DB.platform.superAdmins
    : createFreshDB().platform.superAdmins;
  DB.platform.cloudConfig = {
    provider: 'none', url: '', projectId: '', apiKey: '', collection: 'arctic_hrms', autoSync: false, lastSync: null,
    ...(DB.platform.cloudConfig || {})
  };
  DB.platform.defaultModules = { ...DEFAULT_MODULES_ON, ...(DB.platform.defaultModules || {}) };
  DB.platform.audit = Array.isArray(DB.platform.audit) ? DB.platform.audit : [];
  DB.companies = (Array.isArray(DB.companies) ? DB.companies : []).filter(c => !(c?.prefix === 'APX' && c?.domain === 'apexmfg.in'));

  DB.companies.forEach(c => {
    c.watermarkImg = c.watermarkImg || '';
    c.modules = { ...DEFAULT_MODULES_ON, ...(c.modules || {}) };
    c.settings = {
      defaultPw: DB.platform.defaultPassword || DEFAULT_TEMP_PW,
      forcePwChange: true,
      idPattern: '{PREFIX}{SEQ}',
      currency: 'INR', fyStart: '04',
      pfRate: 12, pfErRate: 12, pfCap: 15000, pfApplyCap: true,
      esicEmpRate: 0.75, esicErRate: 3.25, esicThreshold: 21000,
      ptDefault: 200, ptThreshold: 15000, autoLopFromAtt: true,
      overtimeMultiplier: 1.5, payDayOfMonth: 1,
      attMode: 'biometric_with_manual',
      biometricDeviceNote: 'If attendance is not recorded on the office biometric device, use Manual Punch or Bulk Manual Entry (From Date to To Date).',
      bgWatermark: false, docWatermark: true, watermarkOpacity: 6,
      ...(c.settings || {})
    };
    if (c.settings.attMode === 'biometric_temp_manual') c.settings.attMode = 'biometric_with_manual';
    if (!c.settings.biometricDeviceNote || /temporary manual punch enabled/i.test(c.settings.biometricDeviceNote)) {
      c.settings.biometricDeviceNote = 'If attendance is not recorded on the office biometric device, use Manual Punch or Bulk Manual Entry (From Date to To Date).';
    }
    c.subscription = {
      planId: DB.platform.plans[1]?.id || DB.platform.plans[0]?.id || 'plan_growth',
      status: 'Active',
      billingCycle: 'Monthly',
      renewalDate: shiftM(monthLocal(), 1) + '-01',
      maxEmployees: 100,
      maxAdmins: 10,
      notes: '',
      ...(c.subscription || {})
    };
    c.approvals = { ...defaultApprovalsConfig(), ...(c.approvals || {}) };
    c.rolesConfig = c.rolesConfig || {};
    ROLES.forEach(r => { c.rolesConfig[r] = { ...defaultRolePerms(r), ...(c.rolesConfig[r] || {}) }; });
    if (c.rolesConfig['Upper Authority']) {
      Object.assign(c.rolesConfig['Upper Authority'], {
        manageUsers: false,
        editCompany: false,
        viewAudit: false,
        manageOnboard: false
      });
    }
    c.depts = c.depts || [];
    c.shifts = (c.shifts && c.shifts.length) ? c.shifts : defaultShifts();
    c.roster = c.roster || {};
    c.holidays = c.holidays || [];
    c.leavePolicies = (c.leavePolicies && c.leavePolicies.length) ? c.leavePolicies : defaultLeavePolicies();
    c.leaveAccrualRuns = c.leaveAccrualRuns || {};
    c.users = c.users || [];
    c.emps = c.emps || [];
    c.emps.forEach(e => { if (!e.restrictions || typeof e.restrictions !== 'object') e.restrictions = {}; });
    c.att = c.att || {};
    c.regularizations = c.regularizations || [];
    c.shiftRequests = c.shiftRequests || [];
    c.leaves = c.leaves || [];
    c.balances = c.balances || {};
    c.expenses = c.expenses || [];
    c.loans = c.loans || [];
    c.loanConfig = { ...defaultLoanConfig(), ...(c.loanConfig || {}) };
    if (!Array.isArray(c.loanConfig.gradeRules) || !c.loanConfig.gradeRules.length) {
      c.loanConfig.gradeRules = defaultLoanGradeRules();
    }
    if (typeof c.loanConfig.blockProbation !== 'boolean') c.loanConfig.blockProbation = true;
    if (c.loanConfig.minServiceMonths === 3) c.loanConfig.minServiceMonths = 6;
    if (!Array.isArray(c.loanConfig.preRejectReasons) || !c.loanConfig.preRejectReasons.length) {
      c.loanConfig.preRejectReasons = defaultLoanConfig().preRejectReasons;
    }
    if (c.approvals?.loan && Array.isArray(c.approvals.loan.levels) && c.approvals.loan.levels.length === 2 && c.approvals.loan.levels[0] === 'gm' && c.approvals.loan.levels[1] === 'fin') {
      c.approvals.loan.levels = ['fin'];
    }
    c.assetSeq = Number(c.assetSeq) || 0;
    c.letterSeq = Number(c.letterSeq) || 0;
    c.policies = Array.isArray(c.policies) ? c.policies : [];
    c.documents = Array.isArray(c.documents) ? c.documents : [];
    c.issuedLetters = Array.isArray(c.issuedLetters) ? c.issuedLetters : [];
    c.issuedIdCards = Array.isArray(c.issuedIdCards) ? c.issuedIdCards : [];
    c.assets = Array.isArray(c.assets) ? c.assets : [];
    c.assetRequests = Array.isArray(c.assetRequests) ? c.assetRequests : [];
    c.reviewCycles = Array.isArray(c.reviewCycles) ? c.reviewCycles : [];
    c.goals = Array.isArray(c.goals) ? c.goals : [];
    c.appraisals = Array.isArray(c.appraisals) ? c.appraisals : [];
    c.separations = Array.isArray(c.separations) ? c.separations : [];
    c.candidates = Array.isArray(c.candidates) ? c.candidates : [];
    c.branches = Array.isArray(c.branches) ? c.branches : [];
    c.grades = Array.isArray(c.grades) ? c.grades : [];
    c.lifecycleEvents = Array.isArray(c.lifecycleEvents) ? c.lifecycleEvents : [];
    c.compOffs = Array.isArray(c.compOffs) ? c.compOffs : [];
    c.empAlerts = Array.isArray(c.empAlerts) ? c.empAlerts : [];
    c.dutyRosters = (c.dutyRosters && typeof c.dutyRosters === 'object' && !Array.isArray(c.dutyRosters)) ? c.dutyRosters : {};
    c.feedPosts = Array.isArray(c.feedPosts) ? c.feedPosts : [];
    c.feedConfig = (c.feedConfig && typeof c.feedConfig === 'object' && !Array.isArray(c.feedConfig)) ? c.feedConfig : { enabled: true, openAsHome: true, directPostEmpIds: [], requireApprovalEmpIds: [] };
    if (typeof c.feedConfig.enabled !== 'boolean') c.feedConfig.enabled = true;
    if (typeof c.feedConfig.openAsHome !== 'boolean') c.feedConfig.openAsHome = true;
    if (!Array.isArray(c.feedConfig.directPostEmpIds)) c.feedConfig.directPostEmpIds = [];
    if (!Array.isArray(c.feedConfig.requireApprovalEmpIds)) c.feedConfig.requireApprovalEmpIds = [];
    c.tasks = Array.isArray(c.tasks) ? c.tasks : [];
    c.timesheets = Array.isArray(c.timesheets) ? c.timesheets : [];
    c.courses = Array.isArray(c.courses) ? c.courses : [];
    c.enrollments = Array.isArray(c.enrollments) ? c.enrollments : [];
    c.taxDeclarations = Array.isArray(c.taxDeclarations) ? c.taxDeclarations : [];
    c.suggestions = Array.isArray(c.suggestions) ? c.suggestions : [];
    c.expensePolicy = { kmRate: 8, gradeLimits: {}, ...(c.expensePolicy || {}) };
    c.gratuityConfig = { enabled: true, divisor: 26, daysPerYear: 15, minYears: 5, ...(c.gratuityConfig || {}) };
    c.payrollRuns = c.payrollRuns || {};
    c.salaryRevisions = c.salaryRevisions || [];
    c.tickets = c.tickets || [];
    c.announcements = c.announcements || [];
    c.audit = c.audit || [];
    c.emps.forEach(e => {
      if (!e.employmentType) e.employmentType = 'Full-Time';
      if (e.noticePeriodDays === undefined || e.noticePeriodDays === null || e.noticePeriodDays === '') e.noticePeriodDays = 30;
      if (!e.workLocation) e.workLocation = '';
      if (!e.confirmDate) e.confirmDate = '';
      if (!e.bloodGroup) e.bloodGroup = '';
      ensureEmpBalances(c, e.id);
    });
    if (typeof autoLoadLocalHospitalHierarchy === 'function' && typeof isGlobalIdTaken === 'function') {
      autoLoadLocalHospitalHierarchy(c);
    }
  });
}

function ensureEmpBalances(co, empId) {
  if (!co || !empId) return;
  co.balances[empId] = co.balances[empId] || {};
  co.leavePolicies.forEach(lp => {
    if (lp.code === 'LOP') return;
    if (!co.balances[empId][lp.code]) {
      co.balances[empId][lp.code] = { open: Number(lp.quota) || 0, acc: 0, adj: 0, used: 0 };
    }
  });
}

function generateEmpCode(co) {
  co.empSeq = (Number(co.empSeq) || 0) + 1;
  return formatEmpId(co.settings.idPattern || '{PREFIX}{SEQ}', co.prefix || 'E', co.empSeq);
}

function addPlatformAudit(action, detail) {
  const actor = SESS?.type === 'sa'
    ? (DB.platform.superAdmins.find(a => a.id === SESS.id)?.name || 'Super Admin')
    : 'System';
  DB.platform.audit.unshift({ id: uid('pa'), t: nowStamp(), by: actor, role: SESS?.type === 'sa' ? 'Super Admin' : 'System', action, detail });
  DB.platform.audit = DB.platform.audit.slice(0, 500);
}

function addCoAudit(co, action, detail) {
  if (!co) return;
  const actor = typeof currentActorName === 'function' ? currentActorName() : 'System';
  const role = typeof currentRoleLabel === 'function' ? currentRoleLabel() : 'System';
  co.audit.unshift({ id: uid('ca'), t: nowStamp(), by: actor, role, action, detail });
  co.audit = co.audit.slice(0, 500);
  // Mirror critical platform actions to global audit too
  if (/company|payroll locked|payroll disbursed|password reset|banned|user created|admin/i.test(action)) {
    DB.platform.audit.unshift({ id: uid('pa'), t: nowStamp(), by: actor, role, action: `[${co.prefix}] ${action}`, detail });
    DB.platform.audit = DB.platform.audit.slice(0, 500);
  }
}

/* Persistence & Cloud Database Sync Adapter */
let _cloudTimer = null;
function loadDB() {
  try {
    const raw = lsGet(STORE_KEY);
    DB = raw ? JSON.parse(raw) : null;
  } catch (e) { DB = null; }
  ensureDB();
  try {
    const sRaw = lsGet(SESS_KEY);
    SESS = sRaw ? JSON.parse(sRaw) : null;
  } catch (e) { SESS = null; }
}

let _lastSavedAt = '';
function saveDB(skipCloud = false) {
  try {
    lsSet(STORE_KEY, JSON.stringify(DB));
    if (SESS) lsSet(SESS_KEY, JSON.stringify(SESS));
    else lsDel(SESS_KEY);
    const now = new Date();
    _lastSavedAt = now.toTimeString().slice(0, 8);
    const el = document.getElementById('sys_saved_lbl');
    if (el) el.textContent = _lastSavedAt;
  } catch (e) {
    toast('Storage limit reached. Export a backup JSON from Settings.', 'err');
  }
  if (!skipCloud && DB?.platform?.cloudConfig?.autoSync && DB.platform.cloudConfig.provider !== 'none') {
    clearTimeout(_cloudTimer);
    _cloudTimer = setTimeout(() => { cloudPush(true); }, 1800);
  }
}

async function cloudPush(silent = false) {
  const cfg = DB.platform.cloudConfig;
  if (!cfg || cfg.provider === 'none') { if (!silent) toast('Configure a cloud database first.', 'err'); return false; }
  if (!silent) showBuffer('Syncing data to cloud...');
  try {
    const payload = JSON.stringify({ updatedAt: new Date().toISOString(), db: DB });
    let res;
    if (cfg.provider === 'firestore') {
      if (!cfg.projectId) throw new Error('Firebase Project ID required');
      const col = encodeURIComponent(cfg.collection || 'arctic_hrms');
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/${col}/state${cfg.apiKey ? '?key=' + encodeURIComponent(cfg.apiKey) : ''}`;
      res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { payload: { stringValue: payload }, updatedAt: { stringValue: new Date().toISOString() } } })
      });
    } else if (cfg.provider === 'supabase') {
      if (!cfg.url || !cfg.apiKey) throw new Error('Supabase URL & API Key required');
      const tbl = encodeURIComponent(cfg.collection || 'arctic_hrms');
      const url = `${cfg.url.replace(/\/+$/, '')}/rest/v1/${tbl}`;
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.apiKey,
          'Authorization': `Bearer ${cfg.apiKey}`,
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({ id: 'primary', data: DB, updated_at: new Date().toISOString() })
      });
    } else {
      if (!cfg.url) throw new Error('Endpoint URL required');
      const headers = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
      res = await fetch(cfg.url, { method: 'PUT', headers, body: payload });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    cfg.lastSync = nowStamp();
    saveDB(true);
    if (!silent) toast('Synced to cloud database successfully', 'ok');
    return true;
  } catch (err) {
    if (!silent) toast('Cloud sync failed: ' + (err.message || err), 'err');
    return false;
  } finally {
    if (!silent) hideBuffer();
  }
}

async function cloudPull() {
  const cfg = DB.platform.cloudConfig;
  if (!cfg || cfg.provider === 'none') { toast('Configure a cloud database first.', 'err'); return false; }
  showBuffer('Loading latest data from cloud...');
  try {
    let loaded = null;
    if (cfg.provider === 'firestore') {
      if (!cfg.projectId) throw new Error('Firebase Project ID required');
      const col = encodeURIComponent(cfg.collection || 'arctic_hrms');
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/${col}/state${cfg.apiKey ? '?key=' + encodeURIComponent(cfg.apiKey) : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const doc = await res.json();
      const raw = doc?.fields?.payload?.stringValue;
      if (raw) loaded = JSON.parse(raw).db;
    } else if (cfg.provider === 'supabase') {
      if (!cfg.url || !cfg.apiKey) throw new Error('Supabase URL & API Key required');
      const tbl = encodeURIComponent(cfg.collection || 'arctic_hrms');
      const url = `${cfg.url.replace(/\/+$/, '')}/rest/v1/${tbl}?id=eq.primary&select=data`;
      const res = await fetch(url, { headers: { 'apikey': cfg.apiKey, 'Authorization': `Bearer ${cfg.apiKey}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      loaded = rows?.[0]?.data || null;
    } else {
      if (!cfg.url) throw new Error('Endpoint URL required');
      const headers = {};
      if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
      const res = await fetch(cfg.url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      loaded = body.db || body;
    }
    if (!loaded || !Array.isArray(loaded.companies)) throw new Error('Remote record does not contain valid Arctic HRMS v2 data');
    DB = loaded;
    ensureDB();
    DB.platform.cloudConfig.lastSync = nowStamp();
    saveDB(true);
    toast('Pulled latest data from cloud database', 'ok');
    render();
    return true;
  } catch (err) {
    toast('Cloud pull failed: ' + (err.message || err), 'err');
    return false;
  } finally {
    hideBuffer();
  }
}

function exportBackupJSON() {
  const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arctic-hrms-backup-${todayLocal()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup JSON exported', 'ok');
}

function importBackupJSON(fileInput) {
  const f = fileInput.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = JSON.parse(String(r.result || ''));
      if (!parsed || !parsed.platform || !Array.isArray(parsed.companies)) throw new Error('Invalid backup format');
      DB = parsed;
      ensureDB();
      saveDB();
      toast('Backup imported successfully', 'ok');
      render();
    } catch (e) {
      toast('Import failed: ' + e.message, 'err');
    }
  };
  r.readAsText(f);
}

/* Data lookup helpers */
const getCo = id => DB.companies.find(c => c.id === id) || null;
const getEmp = (co, id) => co?.emps.find(e => e.id === id) || null;
const getDept = (co, id) => co?.depts.find(d => d.id === id) || null;
const getSubDept = (co, deptId, subId) => getDept(co, deptId)?.subs.find(s => s.id === subId) || null;
const getShift = (co, id) => co?.shifts.find(s => s.id === id) || co?.shifts[0] || null;
const getLeavePolicy = (co, code) => co?.leavePolicies.find(lp => lp.code === code) || null;
const empShiftForDate = (co, e, iso) => {
  const ovId = co?.roster?.[`${e.id}|${iso}`];
  return (ovId && co.shifts.find(s => s.id === ovId)) || getShift(co, e.shiftId);
};
const empDeptName = (co, e) => getDept(co, e?.deptId)?.name || 'Unassigned';
const empSubDeptName = (co, e) => getSubDept(co, e?.deptId, e?.subDeptId)?.name || '—';

loadDB();
