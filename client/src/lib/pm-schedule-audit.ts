export interface DbsheetRecord {
  id?: string;
  fields?: string | Record<string, unknown>;
}

export interface AuditCriterion {
  name: string;
  current: string;
  standard: string;
  passed: boolean;
}

export interface AuditRequirement {
  id: string;
  name: string;
  pmOwner: string;
  devOwner: string;
  qaOwner: string;
  pmOwnerId: string;
  devOwnerId: string;
  qaOwnerId: string;
  devInDigitalGov: boolean;
  qaInDigitalGov: boolean;
  project: string;
  productLine: string;
  expectedVersion: string;
  versionLine: string;
  month: string;
  planYear: number;
  onesId: string;
  onesUrl: string;
  deadline: string;
  scheduleConclusion: string;
  subRequirementType: string;
  requirementType: string;
  gateMet: boolean;
  passed: boolean;
  criteria: AuditCriterion[];
}

export type RoleKey = "pm" | "dev" | "qa";

export interface RoleFailBlock {
  role: string;
  person: string;
  userId: string;
  reasons: string[];
}

export const SKIP_SCHED_CONCLUSIONS = new Set(["取消", "排期后下车"]);
export const SUB_REQ_WITH_CHILDREN = "需求-有子需求";
export const TECH_REQUIREMENT = "技术需求";
export const WPS_COLLAB_PROJECT = "WPS协作";
export const UNIFIED_PLATFORM_LINE = "统一平台";
export const GATE_CHECKBOX_FIELD = "是否满足排期会门禁";
export const PRODUCT_LINE_ORDER = ["政务AI", "政务协作", "医疗版", "安全版", "WPS政务365", "统一平台"];
export const SCHEDULE_MEETING_MILESTONE = "需求排期会";

const ILLEGAL_STATUS = new Set([
  "未开始", "需求变更", "挂起", "需求立项中", "需求分析中", "需求终止", "UX设计中",
]);

export const DIGITAL_GOV_DEPT = "数字政务事业部";
export const DEV_WORKLOAD_CRITERION = "开发计划工作量";
export const TEST_WORKLOAD_CRITERION = "测试计划工作量";
export const QA_OWNER_CRITERION = "测试负责人";

export const DEFAULT_RULES = [
  { key: "status", label: "需求状态流转", standard: "不在：未开始 / 需求变更 / 挂起 / 需求立项中 / 需求分析中 / 需求终止 / UX设计中" },
  { key: "review", label: "需求立项评审结论", standard: "不为空，且不为「无」" },
  { key: "source", label: "需求来源", standard: "不为空" },
  { key: "devOwner", label: "开发负责人", standard: "不为空" },
  { key: "dev", label: "开发计划工作量", standard: "不为空；负责人为空时仍检测；已填写且非数字政务事业部人员时豁免" },
  { key: "qaOwner", label: "测试负责人", standard: "不为空；免测需求豁免" },
  { key: "test", label: "测试计划工作量", standard: "不为空；免测需求豁免；负责人为空时仍检测；已填写且非数字政务事业部人员时豁免" },
  { key: "notest", label: "是否免测", standard: "已填写" },
  { key: "line", label: "带出版本线", standard: "Office 项目须包含「国际」或豁免轻审批有链接；其他项目不为空" },
];

function fld(r: DbsheetRecord): Record<string, unknown> {
  if (typeof r.fields === "string") {
    try { return JSON.parse(r.fields) as Record<string, unknown>; } catch { return {}; }
  }
  return (r.fields || {}) as Record<string, unknown>;
}

function str(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join("、");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["displayText", "text", "name", "userName", "user_name", "nickname", "nickName", "label", "value"]) {
      const s = str(o[k]);
      if (s) return s;
    }
  }
  return "";
}

function contactId(v: unknown): string {
  if (v == null) return "";
  const items = Array.isArray(v) ? v : [v];
  for (const item of items) {
    if (typeof item !== "object" || !item) continue;
    const o = item as Record<string, unknown>;
    for (const k of ["id", "user_id", "userId", "uid"]) {
      const raw = o[k];
      if (typeof raw === "string" && raw.trim()) return raw.trim();
      if (typeof raw === "number") return String(raw);
    }
  }
  return "";
}

function parseOnes(f: Record<string, unknown>): { id: string; url: string } {
  const raw = f["ONES ID"];
  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0] as Record<string, unknown>;
    return { id: String(first.displayText || ""), url: String(first.address || "") };
  }
  return { id: "", url: "" };
}

function filled(value: string): boolean {
  const t = value.trim();
  return t !== "" && t !== "空" && t !== "未填" && t !== "-" && t !== "/";
}

export function isCheckboxChecked(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const t = value.trim().toLowerCase();
    return t === "true" || t === "1" || t === "是" || t === "checked" || t === "yes";
  }
  if (Array.isArray(value)) return value.some(isCheckboxChecked);
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    for (const k of ["value", "checked", "selected"]) {
      if (k in o) return isCheckboxChecked(o[k]);
    }
  }
  return false;
}

function hasProject(project: string, name: string): boolean {
  return project.split(/[,，、/\n|]/).some((part) => part.trim() === name);
}

function isOfficeProject(project: string): boolean {
  return hasProject(project, "Office");
}

export function hasWpsCollabProject(project: string): boolean {
  return project.replace(/\s+/g, "").includes(WPS_COLLAB_PROJECT);
}

export function isWpsCollabAutoPass(item: Pick<AuditRequirement, "project">): boolean {
  return hasWpsCollabProject(item.project);
}

export function hasUnifiedPlatformLine(productLine: string): boolean {
  return productLine.split(/[,，、/\n|]/).some((part) => part.trim() === UNIFIED_PLATFORM_LINE);
}

export function isUnifiedPlatformAutoPass(item: Pick<AuditRequirement, "productLine">): boolean {
  return hasUnifiedPlatformLine(item.productLine);
}

function isInDigitalGovDept(fieldValue: unknown): boolean {
  if (fieldValue == null) return false;
  const items = Array.isArray(fieldValue) ? fieldValue : [fieldValue];
  for (const item of items) {
    if (typeof item !== "object" || !item) continue;
    const districts = (item as Record<string, unknown>).districts;
    if (Array.isArray(districts) && districts.some((d) => String(d).includes(DIGITAL_GOV_DEPT))) {
      return true;
    }
  }
  return false;
}

function criterion(name: string, current: string, standard: string, passed: boolean): AuditCriterion {
  return { name, current: current.trim() || "空", standard, passed };
}

function shouldCheckDevWorkload(devOwner: string, devInDigitalGov: boolean): boolean {
  if (!filled(devOwner)) return true;
  return devInDigitalGov;
}

function shouldCheckTestWorkload(qaOwner: string, qaInDigitalGov: boolean, noTest: boolean): boolean {
  if (noTest) return false;
  if (!filled(qaOwner)) return true;
  return qaInDigitalGov;
}

export function applyAuditScope(item: AuditRequirement, autoPass = false): AuditRequirement {
  let criteria = item.criteria;
  const noTest = criteria.find((c) => c.name === "是否免测")?.current === "是";
  if (!shouldCheckDevWorkload(item.devOwner, item.devInDigitalGov)) {
    criteria = criteria.filter((c) => c.name !== DEV_WORKLOAD_CRITERION);
  }
  if (noTest) {
    criteria = criteria.filter((c) => c.name !== QA_OWNER_CRITERION);
  }
  if (!shouldCheckTestWorkload(item.qaOwner, item.qaInDigitalGov, noTest)) {
    criteria = criteria.filter((c) => c.name !== TEST_WORKLOAD_CRITERION);
  }
  if (autoPass) {
    criteria = criteria.map((c) => ({ ...c, passed: true }));
  }
  return { ...item, criteria, passed: autoPass || criteria.every((c) => c.passed) };
}

export function isTechNoTestAutoPass(item: Pick<AuditRequirement, "requirementType" | "criteria">): boolean {
  const noTest = item.criteria.find((c) => c.name === "是否免测")?.current === "是";
  return noTest && item.requirementType === TECH_REQUIREMENT;
}

export function parseAuditRequirements(records: DbsheetRecord[]): AuditRequirement[] {
  return records.map((r, index) => {
    const f = fld(r);
    const o = parseOnes(f);
    const status = str(f["状态"]);
    const review = str(f["需求立项评审结论"]);
    const source = str(f["需求来源"]);
    const dev = str(f["开发计划工作量（人/天）"]);
    const test = str(f["测试计划工作量（人/天）"]);
    const notest = str(f["是否免测"]);
    const line = str(f["带出版本线"]);
    const exemption = str(f["豁免轻审批"]);
    const project = str(fieldByName(f, "所属项目"));
    const productLine = str(fieldByName(f, "所属产品线"));
    const isOffice = isOfficeProject(project);
    const linePass = isOffice
      ? line.includes("国际") || filled(exemption)
      : filled(line);
    const lineStandard = isOffice
      ? "Office 项目：须包含「国际」，或豁免轻审批有链接/编号"
      : "不为空";
    const lineCurrent = line || (isOffice && exemption ? `豁免轻审批：${exemption}` : "");
    const devOwner = str(f["开发负责人"]);
    const qaOwner = str(f["测试负责人"]);
    const devInDigitalGov = isInDigitalGovDept(f["开发负责人·部门"]);
    const qaInDigitalGov = isInDigitalGovDept(f["测试负责人·部门"]);
    const subRequirementType = str(f["需求类型（子需求）"]);
    const requirementType = str(f["需求类型"]);
    const isParentWithChildren = subRequirementType === SUB_REQ_WITH_CHILDREN;
    const autoPass = isParentWithChildren
      || (notest === "是" && requirementType === TECH_REQUIREMENT)
      || hasWpsCollabProject(project)
      || hasUnifiedPlatformLine(productLine);
    const criteria = [
      criterion("需求状态流转", status, "不在不合规状态池", !!status && !ILLEGAL_STATUS.has(status)),
      criterion("需求立项评审结论", review, "不为空且不为「无」", filled(review) && review !== "无"),
      criterion("需求来源", source, "不为空", filled(source)),
      criterion("开发负责人", devOwner, "不为空", filled(devOwner)),
      criterion(DEV_WORKLOAD_CRITERION, dev, "不为空", filled(dev)),
      criterion(QA_OWNER_CRITERION, qaOwner, "不为空", filled(qaOwner)),
      criterion(TEST_WORKLOAD_CRITERION, test, "不为空", filled(test)),
      criterion("是否免测", notest, "已填写", filled(notest)),
      criterion("带出版本线", lineCurrent, lineStandard, linePass),
    ];
    return applyAuditScope({
      id: r.id || `row-${index}`,
      name: str(f["标题"]) || "未命名需求",
      pmOwner: str(f["产品负责人"]),
      devOwner,
      qaOwner,
      pmOwnerId: contactId(f["产品负责人"]),
      devOwnerId: contactId(f["开发负责人"]),
      qaOwnerId: contactId(f["测试负责人"]),
      devInDigitalGov,
      qaInDigitalGov,
      project,
      productLine,
      expectedVersion: str(f["期望带出版本"]),
      versionLine: line,
      month: str(f["排期月度"]) || str(f["规划月度"]) || str(f["规划月份"]) || str(f["计划月份"]),
      planYear: 2027, // 默认设为当前主年份
      onesId: o.id,
      onesUrl: o.url,
      deadline: str(f["计划提测时间"]),
      scheduleConclusion: str(f["排期结论"]),
      subRequirementType,
      requirementType,
      gateMet: isCheckboxChecked(fieldByName(f, GATE_CHECKBOX_FIELD)),
      passed: criteria.every((c) => c.passed),
      criteria,
    }, autoPass);
  });
}

export function matchesExpectedVersion(text: string, year: number, month: number): boolean {
  const haystack = text.trim();
  if (!haystack) return false;
  const yy = String(year).slice(-2);
  const mm = String(month).padStart(2, "0");
  if (haystack.includes(`${yy}${mm}`)) return true;
  const hasYear = haystack.includes(yy) || haystack.includes(String(year));
  const hasMonthLabel = new RegExp(`(^|[^0-9])${month}月`).test(haystack);
  return hasYear && hasMonthLabel;
}

export function matchesPlanMonth(planMonth: string, year: number, month: number): boolean {
  const clean = planMonth.trim();
  if (!clean) return false;
  
  // 精确匹配，如 "9月"
  if (clean === `${month}月`) return true;
  
  // 支持复合月份，如 "1&2月", "2&3月", "9月,10月", "9月，10月"
  // 提取数字并与当前过滤的目标 month 比对
  const nums = Array.from(clean.matchAll(/\d+/g)).map((m) => parseInt(m[0], 10));
  return nums.includes(month);
}

const ONES_ID_TOKEN = /^#?\d+$/;
export const ONES_ID_FORMAT_HINT = "查询格式仅支持 2445069 或 #2445069，多个 ID 请用、分隔";

export function parseOnesIdQuery(query: string): { ok: true; ids: string[] } | { ok: false; error: string } {
  const tokens = query.split("、").map((part) => part.trim()).filter((part) => part.length > 0);
  if (tokens.length === 0) {
    return { ok: false, error: "请输入 ONES ID" };
  }
  if (tokens.some((token) => !ONES_ID_TOKEN.test(token))) {
    return { ok: false, error: ONES_ID_FORMAT_HINT };
  }
  return { ok: true, ids: [...new Set(tokens.map((token) => token.replace(/^#/, "")))] };
}

export function normalizeOnesId(onesId: string): string {
  return onesId.trim().replace(/^ones-?/i, "").replace(/^#/, "");
}

export function matchesOnesId(onesId: string, queryIds: string[]): boolean {
  const stored = normalizeOnesId(onesId);
  if (!stored) return false;
  return queryIds.includes(stored);
}

export function roleOfCriterion(name: string): RoleKey {
  if (name === DEV_WORKLOAD_CRITERION || name === "开发负责人") return "dev";
  if (name === TEST_WORKLOAD_CRITERION || name === QA_OWNER_CRITERION) return "qa";
  return "pm";
}

export function formatFailReason(c: AuditCriterion): string {
  if (c.name === "需求状态流转") {
    return `状态为「${c.current}」（不可以为需求立项中/需求分析中/未开始/待公审/需求终止/挂起/需求变更/UX设计中）`;
  }
  if (c.name === "带出版本线") {
    if (c.standard.includes("国际")) {
      return `带出版本线不包含国际（当前: ${c.current}）且豁免轻审批无链接`;
    }
    return "带出版本线为空";
  }
  if (!c.current || c.current === "空" || c.current === "未填" || c.current === "无") {
    return `${c.name}为空`;
  }
  return `${c.name}为「${c.current}」（标准: ${c.standard}）`;
}

export function failedCriterionNames(row: AuditRequirement): string[] {
  return row.criteria.filter((c) => !c.passed).map((c) => c.name);
}

/** 未选时展示全部；多选为或关系，命中任一不合规项即保留 */
export function matchesFailCriteria(row: AuditRequirement, selected: string[]): boolean {
  if (selected.length === 0) return true;
  const names = new Set(failedCriterionNames(row));
  return selected.some((name) => names.has(name));
}

export type CountedOption = { value: string; label: string; count: number };
export type FailGroupBy = "team" | "criterion";

export interface AuditRowGroup {
  key: string;
  title: string;
  badge: string;
  rows: AuditRequirement[];
}

function orderedKeys(keys: Iterable<string>, preferredOrder: string[]): string[] {
  const present = new Set(keys);
  const extras = [...present]
    .filter((name) => !preferredOrder.includes(name))
    .sort((a, b) => a.localeCompare(b, "zh"));
  return [...preferredOrder, ...extras].filter((name) => present.has(name));
}

function countedFromMap(counts: Map<string, number>, preferredOrder: string[]): CountedOption[] {
  return orderedKeys(counts.keys(), preferredOrder)
    .map((name) => ({ value: name, label: name, count: counts.get(name) ?? 0 }));
}

export function failCriterionOptions(rows: AuditRequirement[]): CountedOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const name of failedCriterionNames(row)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return countedFromMap(counts, DEFAULT_RULES.map((rule) => rule.label));
}

export function productLineKey(row: AuditRequirement): string {
  return row.productLine.trim() || "未填写";
}

export function matchesProductLines(row: AuditRequirement, selected: string[]): boolean {
  if (selected.length === 0) return true;
  return selected.includes(productLineKey(row));
}

export function productLineOptions(rows: AuditRequirement[]): CountedOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = productLineKey(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return countedFromMap(counts, PRODUCT_LINE_ORDER);
}

export function ownerNames(row: AuditRequirement): string[] {
  return [...new Set([row.pmOwner, row.devOwner, row.qaOwner].map((name) => name.trim()).filter(Boolean))];
}

export function matchesOwners(row: AuditRequirement, selected: string[]): boolean {
  if (selected.length === 0) return true;
  const names = new Set(ownerNames(row));
  return selected.some((name) => names.has(name));
}

export function ownerOptions(rows: AuditRequirement[]): CountedOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const name of ownerNames(row)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return countedFromMap(counts, []);
}

export function filterFailedRequirements(rows: AuditRequirement[], filters: {
  productLines: string[];
  failCriteria: string[];
  owners: string[];
}): AuditRequirement[] {
  return rows.filter((row) => (
    matchesProductLines(row, filters.productLines)
    && matchesFailCriteria(row, filters.failCriteria)
    && matchesOwners(row, filters.owners)
  ));
}

export function groupByFailCriterion(rows: AuditRequirement[], selected: string[] = []): AuditRowGroup[] {
  const allow = new Set(selected);
  const map = new Map<string, AuditRequirement[]>();
  for (const row of rows) {
    for (const name of failedCriterionNames(row)) {
      if (allow.size > 0 && !allow.has(name)) continue;
      const list = map.get(name) ?? [];
      list.push(row);
      map.set(name, list);
    }
  }
  return orderedKeys(map.keys(), DEFAULT_RULES.map((rule) => rule.label))
    .map((name) => ({
      key: name,
      title: name,
      badge: "不合规项",
      rows: map.get(name) ?? [],
    }));
}

export function groupAuditRows(rows: AuditRequirement[], groupBy: FailGroupBy, selectedCriteria: string[] = []): AuditRowGroup[] {
  if (groupBy === "criterion") return groupByFailCriterion(rows, selectedCriteria);
  return groupByProductLine(rows);
}

export function failReasonsByRole(row: AuditRequirement): RoleFailBlock[] {
  const buckets: Record<RoleKey, RoleFailBlock> = {
    pm: { role: "产品负责人", person: row.pmOwner, userId: row.pmOwnerId, reasons: [] },
    dev: { role: "开发负责人", person: row.devOwner, userId: row.devOwnerId, reasons: [] },
    qa: { role: "测试负责人", person: row.qaOwner, userId: row.qaOwnerId, reasons: [] },
  };
  for (const c of row.criteria) {
    if (c.passed) continue;
    buckets[roleOfCriterion(c.name)].reasons.push(formatFailReason(c));
  }
  return (["pm", "dev", "qa"] as RoleKey[]).map((key) => buckets[key]).filter((block) => block.reasons.length > 0);
}

function fieldByName(f: Record<string, unknown>, name: string): unknown {
  if (name in f) return f[name];
  const key = Object.keys(f).find((k) => k.trim() === name);
  return key ? f[key] : undefined;
}

function dateValueToString(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") {
    const ms = v > 1e12 ? v : v * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return formatDateInShanghai(d);
  }
  if (typeof v === "object" && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const k of ["displayText", "text", "value", "date", "data"]) {
      if (o[k] == null || o[k] === v) continue;
      const nested = dateValueToString(o[k]);
      if (nested) return nested;
    }
  }
  const raw = str(v).trim();
  if (!raw) return "";
  const matched = raw.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (matched) {
    const d = new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]));
    if (!Number.isNaN(d.getTime())) return formatDateInShanghai(d);
  }
  if (/^\d{10,13}$/.test(raw)) {
    const n = Number(raw);
    const ms = n > 1e12 ? n : n * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return formatDateInShanghai(d);
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return formatDateInShanghai(parsed);
  return raw;
}

function formatDateInShanghai(d: Date): string {
  return d.toLocaleDateString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function planDateFieldNames(month: number): string[] {
  const prefixed = `${month}月计划完成日期`;
  if (month === 6) return [prefixed, "计划完成日期"];
  return [prefixed];
}

/** 从「迭代里程碑」表中取「需求排期会」对应月份的计划完成日期 */
export function lookupScheduleMeetingPlanDate(records: DbsheetRecord[], month: number): string {
  for (const record of records) {
    const f = fld(record);
    const name = str(fieldByName(f, "里程碑")).trim();
    if (name !== SCHEDULE_MEETING_MILESTONE && !name.includes(SCHEDULE_MEETING_MILESTONE)) continue;
    for (const fieldName of planDateFieldNames(month)) {
      const formatted = dateValueToString(fieldByName(f, fieldName));
      if (formatted) return formatted;
    }
  }
  return "";
}

export function groupByProductLine(rows: AuditRequirement[]): AuditRowGroup[] {
  const map = new Map<string, AuditRequirement[]>();
  for (const row of rows) {
    const key = productLineKey(row);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return orderedKeys(map.keys(), PRODUCT_LINE_ORDER)
    .map((productLine) => ({
      key: productLine,
      title: productLine,
      badge: "所属产品线",
      rows: map.get(productLine) ?? [],
    }));
}
