import {
  AffiliationRecord,
  AuditLogEntry,
  DepartmentRecord,
  EntityDefinition,
  EntityId,
  JobTitleRecord,
  PersonRecord,
  PositionRecord,
  RawPositionSeed,
  RoleScope,
} from '../types/org';
import {
  createDefaultAffiliations,
  createDefaultDepartmentsByEntity,
  createDefaultJobTitles,
  resolvePositionDepartments,
} from '../utils/orgCatalogs';

export const ROLE_SCOPE_OPTIONS: { value: RoleScope; label: string }[] = [
  { value: 'ADMIN_ALL', label: 'صلاحية: مدير النظام المؤسسي (جميع الكيانات)' },
  { value: 'HR_TRM', label: 'صلاحية: موارد بشرية (جمعية ترميم فقط)' },
  { value: 'HR_WTH', label: 'صلاحية: موارد بشرية (شركة وثر فقط)' },
  { value: 'VIEWER', label: 'صلاحية: عرض واستعراض فقط' },
];

export const INITIAL_SPEC: {
  entities: EntityDefinition[];
  entitiesData: Record<EntityId, RawPositionSeed[]>;
} = {
  entities: [
    { id: 'TRM', name: 'جمعية ترميم للتنمية' },
    { id: 'WTH', name: 'شركة وثر العمارة' },
    { id: 'GRS', name: 'وقف غراس' },
  ],
  entitiesData: {
    TRM: [
      { id: 'TRM-CEO', employeeName: null, jobTitle: 'الرئيس التنفيذي', department: 'الإدارة التنفيذية', parentPositionId: null, employmentStatus: 'unconfirmed', sourceStatus: 'not_provided' },
      { id: 'TRM-ASSISTANT-CEO', employeeName: 'دعاء توفيق إمام', jobTitle: 'مساعد الرئيس التنفيذي', department: 'الإدارة التنفيذية', parentPositionId: 'TRM-CEO', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-CEO-OFFICE', employeeName: 'مريم عبد السلام ملا', jobTitle: 'المشرف العام على مكتب الرئيس التنفيذي', department: 'مكتب الرئيس التنفيذي', parentPositionId: 'TRM-CEO', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-CEO-ADVISOR', employeeName: 'أنور بن علي العاصمي', jobTitle: 'مستشار الرئيس التنفيذي', department: 'مكتب الرئيس التنفيذي', parentPositionId: 'TRM-CEO', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-TRANSFORMATION', employeeName: 'أنور بن علي العاصمي', jobTitle: 'مدير إدارة التحول المؤسسي', department: 'التحول المؤسسي', parentPositionId: 'TRM-CEO', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation', notes: 'يشغل المنصب بالتكليف' },
      { id: 'TRM-STRATEGY', employeeName: 'خديجة إبراهيم الغامدي', jobTitle: 'مدير مكتب الاستراتيجية وإدارة المشاريع', department: 'التحول المؤسسي', parentPositionId: 'TRM-TRANSFORMATION', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-EXCELLENCE', employeeName: 'جنى عبدالله الزهراني', jobTitle: 'مدير التميز المؤسسي', department: 'التحول المؤسسي', parentPositionId: 'TRM-TRANSFORMATION', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-COMMUNICATION', employeeName: 'سعود حكم عسيري', jobTitle: 'مدير التواصل المؤسسي', department: 'التحول المؤسسي', parentPositionId: 'TRM-TRANSFORMATION', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-CONTENT', employeeName: null, jobTitle: 'أخصائي صياغة المحتوى', department: 'التحول المؤسسي', parentPositionId: 'TRM-TRANSFORMATION', employmentStatus: 'vacant', sourceStatus: 'not_provided' },
      { id: 'TRM-DESIGN', employeeName: 'أنوار وليد حسن', jobTitle: 'أخصائي تصميم داخلي', department: 'التحول المؤسسي', parentPositionId: 'TRM-TRANSFORMATION', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-FINANCE', employeeName: 'سلمان رده المالكي', jobTitle: 'مدير الإدارة المالية', department: 'الإدارة المالية', parentPositionId: 'TRM-CEO', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-ACCOUNTING-HEAD', employeeName: null, jobTitle: 'رئيس الحسابات', department: 'الإدارة المالية', parentPositionId: 'TRM-FINANCE', employmentStatus: 'vacant', sourceStatus: 'not_provided' },
      { id: 'TRM-ACCOUNTANT', employeeName: 'عبد الرحمن حويكم الحربي', jobTitle: 'محاسب', department: 'الإدارة المالية', parentPositionId: 'TRM-ACCOUNTING-HEAD', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation', notes: 'تكون التبعية لمدير الإدارة المالية مباشرة عند شغور منصب رئيس الحسابات' },
      { id: 'TRM-BENEFICIARY', employeeName: 'ديمه عبدالله العقيل', jobTitle: 'مدير إدارة تجربة المستفيدين', department: 'تجربة المستفيدين', parentPositionId: 'TRM-ASSISTANT-CEO', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-SOCIAL-RESEARCH', employeeName: 'أسرار محمد الزبيدي', jobTitle: 'أخصائي بحث اجتماعي', department: 'تجربة المستفيدين', parentPositionId: 'TRM-BENEFICIARY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-EMPOWERMENT', employeeName: 'فهد حسين الحلواني', jobTitle: 'أخصائي تمكين', department: 'تجربة المستفيدين', parentPositionId: 'TRM-BENEFICIARY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-DOCUMENTATION', employeeName: 'خليل عادل سبحي', jobTitle: 'أخصائي توثيق', department: 'تجربة المستفيدين', parentPositionId: 'TRM-BENEFICIARY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-SHARED-SERVICES', employeeName: 'سعود حكم عسيري', jobTitle: 'مدير إدارة الخدمات المشتركة', department: 'الخدمات المشتركة', parentPositionId: 'TRM-ASSISTANT-CEO', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-HR', employeeName: 'عمر عبد الكريم جنيدي', jobTitle: 'أخصائي موارد بشرية', department: 'الخدمات المشتركة', parentPositionId: 'TRM-SHARED-SERVICES', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-SUPPORT-1', employeeName: 'محمد أحمد الزهراني', jobTitle: 'أخصائي خدمات مساندة', department: 'الخدمات المشتركة', parentPositionId: 'TRM-SHARED-SERVICES', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-SUPPORT-2', employeeName: 'نبيل قائد الصغير', jobTitle: 'أخصائي خدمات مساندة', department: 'الخدمات المشتركة', parentPositionId: 'TRM-SHARED-SERVICES', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-SUSTAINABILITY', employeeName: 'مرام عبدالرحمن الأبيح', jobTitle: 'مدير إدارة الاستدامة والتطوع', department: 'الاستدامة والتطوع', parentPositionId: 'TRM-ASSISTANT-CEO', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-DONOR-RELATIONS', employeeName: 'عبدالله عمر با ناعمة', jobTitle: 'مدير علاقات مانحين', department: 'الاستدامة والتطوع', parentPositionId: 'TRM-SUSTAINABILITY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-MARKETING', employeeName: 'تركي محمد الأسمري', jobTitle: 'أخصائي علاقات عامة وتسويق', department: 'الاستدامة والتطوع', parentPositionId: 'TRM-SUSTAINABILITY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-PARTNERSHIPS', employeeName: 'روثانا إبراهيم الصاعدي', jobTitle: 'أخصائي شراكات', department: 'الاستدامة والتطوع', parentPositionId: 'TRM-SUSTAINABILITY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-VOLUNTEER', employeeName: 'شوق المطيري', jobTitle: 'أخصائي تطوع', department: 'الاستدامة والتطوع', parentPositionId: 'TRM-SUSTAINABILITY', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'TRM-INVESTMENT-PROJECTS', employeeName: null, jobTitle: 'مدير إدارة المشاريع الاستثمارية', department: 'المشاريع الاستثمارية', parentPositionId: 'TRM-ASSISTANT-CEO', employmentStatus: 'vacant', sourceStatus: 'not_provided' },
      { id: 'TRM-INNOVATION', employeeName: 'محمد علي الشهري', jobTitle: 'أخصائي ابتكار / مهندس مشروع', department: 'المشاريع الاستثمارية', parentPositionId: 'TRM-INVESTMENT-PROJECTS', employmentStatus: 'acting', assignmentType: 'acting', sourceStatus: 'needs_confirmation' },
    ],
    WTH: [
      { id: 'WTH-MANAGING-DIRECTOR', employeeName: 'د. عبدالله بن علي آل دربه', jobTitle: 'العضو المنتدب', department: 'الإدارة التنفيذية', parentPositionId: null, employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-PROJECTS', employeeName: 'علاء عبدالرحمن الحارثي', jobTitle: 'مدير إدارة المشاريع', department: 'إدارة المشاريع', parentPositionId: 'WTH-MANAGING-DIRECTOR', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-SECRETARY', employeeName: 'سلطان صالح الجهني', jobTitle: 'سكرتير تنفيذي', department: 'الإدارة التنفيذية', parentPositionId: 'WTH-MANAGING-DIRECTOR', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-ENGINEER-1', employeeName: 'عبدالهادي حبيب الله تركستاني', jobTitle: 'مهندس مشاريع', department: 'إدارة المشاريع', parentPositionId: 'WTH-PROJECTS', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-ENGINEER-2', employeeName: 'أحمد عبد الرحمن القرشي', jobTitle: 'مهندس مشاريع', department: 'إدارة المشاريع', parentPositionId: 'WTH-PROJECTS', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-ENGINEER-3', employeeName: 'منذر عبداللطيف الخميسي', jobTitle: 'مهندس مشاريع', department: 'إدارة المشاريع', parentPositionId: 'WTH-PROJECTS', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-ENGINEER-4', employeeName: 'يزيد بندر الغامدي', jobTitle: 'مهندس مشاريع', department: 'إدارة المشاريع', parentPositionId: 'WTH-PROJECTS', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-PROCUREMENT', employeeName: 'عوض عبدالله الأسمري', jobTitle: 'مدير العقود والمشتريات', department: 'العقود والمشتريات', parentPositionId: 'WTH-MANAGING-DIRECTOR', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
      { id: 'WTH-FINANCE', employeeName: 'سلمان رده المالكي', jobTitle: 'مشرف الإدارة المالية', department: 'الإدارة المالية', parentPositionId: 'WTH-MANAGING-DIRECTOR', employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation' },
    ],
    GRS: [
      { id: 'GRS-ENDOWMENT-DEVELOPMENT', employeeName: 'بندر عبدالله الصنعاني', jobTitle: 'مدير تطوير الأوقاف', department: 'تطوير الأوقاف', parentPositionId: null, employmentStatus: 'unconfirmed', sourceStatus: 'needs_confirmation', notes: 'ورد في الكشف أن مرجعيته الرئيس التنفيذي لترميم للتنمية' },
    ],
  },
};

export function createInitialStoreState(): {
  entities: EntityDefinition[];
  departmentsByEntity: Record<EntityId, DepartmentRecord[]>;
  jobTitles: JobTitleRecord[];
  affiliations: AffiliationRecord[];
  persons: PersonRecord[];
  positionsByEntity: Record<EntityId, PositionRecord[]>;
  cardOffsetsByEntity: Record<EntityId, Record<string, { x: number; y: number }>>;
  collapsedIdsByEntity: Record<EntityId, string[]>;
  auditLogs: AuditLogEntry[];
  lastUpdated: string;
} {
  const persons: PersonRecord[] = [];
  let personCounter = 1;

  const getOrCreatePersonId = (name: string | null): string | null => {
    if (!name) return null;
    const existing = persons.find((p) => p.fullName === name);
    if (existing) return existing.id;
    const pid = `PER-${String(personCounter++).padStart(3, '0')}`;
    persons.push({ id: pid, fullName: name });
    return pid;
  };

  const departmentsByEntity = createDefaultDepartmentsByEntity();

  const positionsByEntity: Record<EntityId, PositionRecord[]> = {
    TRM: [],
    WTH: [],
    GRS: [],
  };

  (Object.keys(INITIAL_SPEC.entitiesData) as EntityId[]).forEach((entityId) => {
    const entityDepts = departmentsByEntity[entityId] || [];
    positionsByEntity[entityId] = INITIAL_SPEC.entitiesData[entityId].map((pos) => {
      const resolved = resolvePositionDepartments(pos, entityDepts);
      return {
        ...pos,
        mainDepartment: resolved.mainDepartment,
        subDepartment: resolved.subDepartment,
        entityId,
        personId: getOrCreatePersonId(pos.employeeName),
        archived: false,
        assignmentType: pos.assignmentType || 'permanent',
      };
    });
  });

  const jobTitles = createDefaultJobTitles(positionsByEntity);
  const affiliations = createDefaultAffiliations();

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'AUD-0001',
      timestamp: '2026-12-13 07:00',
      user: 'نظام التهيئة الأولي',
      entityId: 'ALL',
      operation: 'تهيئة البيانات الأولية',
      targetId: 'TRM, WTH, GRS',
      reason: 'تحميل بيانات الكيانات الثلاثة من مواصفات JSON المعتمدة (بحاجة للتأكيد)',
      before: null,
      after: { entitiesCount: 3, personsCount: persons.length },
    },
  ];

  return {
    entities: INITIAL_SPEC.entities.map((e) => ({ ...e })),
    departmentsByEntity,
    jobTitles,
    affiliations,
    persons,
    positionsByEntity,
    cardOffsetsByEntity: { TRM: {}, WTH: {}, GRS: {} },
    collapsedIdsByEntity: { TRM: [], WTH: [], GRS: [] },
    auditLogs,
    lastUpdated: '2026-12-13 07:09',
  };
}
