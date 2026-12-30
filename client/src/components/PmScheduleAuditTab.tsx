import { useState, useEffect } from "react";
import type { ReactNode } from "react";
import type { Wps365Client } from "@ks-open/capability/client/wps365";
import { toast } from "sonner";
import {
  Search,
  X,
  Download,
  Settings2,
  CheckCircle2,
  XCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Send,
  ListChecks,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AuditRequirement, CountedOption, DbsheetRecord, FailGroupBy, RoleFailBlock } from "@/lib/pm-schedule-audit";
import {
  DEFAULT_RULES,
  SKIP_SCHED_CONCLUSIONS,
  SUB_REQ_WITH_CHILDREN,
  failCriterionOptions,
  failReasonsByRole,
  filterFailedRequirements,
  groupAuditRows,
  isTechNoTestAutoPass,
  isUnifiedPlatformAutoPass,
  isWpsCollabAutoPass,
  ONES_ID_FORMAT_HINT,
  lookupScheduleMeetingPlanDate,
  matchesExpectedVersion,
  matchesOnesId,
  matchesPlanMonth,
  ownerOptions,
  parseAuditRequirements,
  parseOnesIdQuery,
  productLineOptions,
} from "@/lib/pm-schedule-audit";
import {
  buildPushPreview,
  fetchPushContact,
  formatMonthLabel,
  formatPushMessagePreview,
  QA_OWNER_FALLBACK_OPTIONS,
  resolvePushRecipients,
  sendPushToRecipients,
  type PushPreview,
} from "@/lib/pm-audit-push";
import { syncGateCheckboxes } from "@/lib/pm-audit-gate-sync";

const YEAR_OPTIONS = [2025, 2026, 2027];
const MONTH_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const FAIL_GROUP_BY_OPTIONS: { value: FailGroupBy; label: string }[] = [
  { value: "team", label: "所属产品线" },
  { value: "criterion", label: "不合规项" },
];
type FilterTab = "belong" | "plan" | "ones";

export function PmScheduleAuditTab(props: {
  records: DbsheetRecord[];
  milestoneRecords?: DbsheetRecord[];
  loading?: boolean;
  wps?: Wps365Client | null;
  onGateSynced?: () => void;
  currentYear?: number; // 增加顶层状态绑定的当前年份
}) {
  const defaultYear = props.currentYear ?? 2027;
  const [filterTab, setFilterTab] = useState<FilterTab>("belong");
  const [belongYear, setBelongYear] = useState(defaultYear);
  const [belongMonth, setBelongMonth] = useState(1);
  const [planYear, setPlanYear] = useState(defaultYear);
  const [planMonth, setPlanMonth] = useState(1);
  const [onesId, setOnesId] = useState("");
  const [appliedOnesId, setAppliedOnesId] = useState("");
  const [onesYear, setOnesYear] = useState(defaultYear);
  const [onesMonth, setOnesMonth] = useState(1);
  const [passOpen, setPassOpen] = useState(false);
  const [failOpen, setFailOpen] = useState(true);
  const [detail, setDetail] = useState<AuditRequirement | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pushOpen, setPushOpen] = useState(false);
  const [pushPreview, setPushPreview] = useState<PushPreview | null>(null);
  const [pushing, setPushing] = useState(false);
  const [pushContactName, setPushContactName] = useState("PM");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingSchedule, setMeetingSchedule] = useState("");
  const [pushYear, setPushYear] = useState(props.currentYear ?? 2027);
  const [pushMonth, setPushMonth] = useState(1);
  const [qaFallbackPerson, setQaFallbackPerson] = useState("");
  const [failGroupBy, setFailGroupBy] = useState<FailGroupBy>("team");
  const [selectedFailCriteria, setSelectedFailCriteria] = useState<string[]>([]);
  const [selectedProductLines, setSelectedProductLines] = useState<string[]>([]);
  const [selectedOwners, setSelectedOwners] = useState<string[]>([]);
  const [syncingGate, setSyncingGate] = useState(false);

  // 监听外部年份变动更新组件内年度状态
  useEffect(() => {
    const yr = props.currentYear ?? 2027;
    setBelongYear(yr);
    setPlanYear(yr);
    setOnesYear(yr);
    setPushYear(yr);
  }, [props.currentYear]);

  const auditYear = filterTab === "plan" ? planYear : filterTab === "ones" ? onesYear : belongYear;
  const belongYY = String(belongYear).slice(-2);
  const auditMonth = filterTab === "plan" ? planMonth : filterTab === "ones" ? onesMonth : belongMonth;
  const pushMonthLabel = formatMonthLabel(pushYear, pushMonth);
  const pushContext = {
    monthLabel: pushMonthLabel,
    meetingDate,
    meetingSchedule,
  };

  const applyPushMeetingMonth = (year: number, month: number) => {
    setPushYear(year);
    setPushMonth(month);
    if (filterTab === "ones") {
      setOnesYear(year);
      setOnesMonth(month);
    }
    setMeetingDate(lookupScheduleMeetingPlanDate(props.milestoneRecords ?? [], month));
  };

  const inScope = parseAuditRequirements(props.records)
    .filter((item) => !SKIP_SCHED_CONCLUSIONS.has(item.scheduleConclusion));


  const matchedVersions = [...new Set(
    inScope
      .filter((item) => matchesExpectedVersion(item.expectedVersion, belongYear, belongMonth))
      .map((item) => item.expectedVersion),
  )];

  const matchedPlanCount = inScope.filter(
    (item) => matchesPlanMonth(item.month, planYear, planMonth),
  ).length;

  const onesQuery = parseOnesIdQuery(appliedOnesId);
  const filtered = inScope.filter((item) => {
    if (filterTab === "belong") {
      return matchesExpectedVersion(item.expectedVersion, belongYear, belongMonth);
    }
    if (filterTab === "plan") {
      return matchesPlanMonth(item.month, planYear, planMonth);
    }
    if (!onesQuery.ok) return false;
    return matchesOnesId(item.onesId, onesQuery.ids);
  });

  const passed = filtered.filter((item) => item.passed);
  const failed = filtered.filter((item) => !item.passed);
  const displayedFailed = filterFailedRequirements(failed, {
    productLines: selectedProductLines,
    failCriteria: selectedFailCriteria,
    owners: selectedOwners,
  });
  const failOptions = failCriterionOptions(failed);
  const teamOptions = productLineOptions(failed);
  const peopleOptions = ownerOptions(failed);
  const selectedFailedCount = selectedIds.filter((id) => {
    const item = inScope.find((row) => row.id === id);
    return item && !item.passed;
  }).length;

  const buildCurrentPushPreview = (fallbackPerson: string) => buildPushPreview(inScope, selectedIds, {
    monthLabel: formatMonthLabel(auditYear, auditMonth),
    meetingDate: "",
    meetingSchedule: "",
  }, { qaFallbackPerson: fallbackPerson });

  const openPushDialog = async () => {
    const preview = buildCurrentPushPreview("");
    if (preview.skippedNoSelection) {
      toast.info("请先勾选要推送的未达标需求");
      return;
    }
    if (preview.recipients.length === 0 && !preview.needsQaFallback) {
      toast.info(preview.skippedPassed > 0 ? "所选需求均已达标，无需推送" : "所选需求没有可推送的不满足原因");
      return;
    }
    const contact = await fetchPushContact();
    setPushContactName(contact?.userName || "PM");
    applyPushMeetingMonth(auditYear, auditMonth);
    setMeetingSchedule("");
    setQaFallbackPerson("");
    setPushPreview(preview);
    setPushOpen(true);
  };

  const applyQaFallback = (person: string) => {
    setQaFallbackPerson(person);
    setPushPreview(buildCurrentPushPreview(person));
  };

  const writeGateCheckboxes = async () => {
    if (!props.wps) {
      toast.error("无法写回多维表，请确认已登录 WPS");
      return;
    }
    if (filtered.length === 0) {
      toast.info("当前没有可写回的需求");
      return;
    }
    setSyncingGate(true);
    try {
      const result = await syncGateCheckboxes(props.wps, filtered);
      if (result.updated === 0) {
        toast.info("当前筛选结果与「是否满足排期会门禁」已一致");
        return;
      }
      toast.success(`已写回 ${result.updated} 条：达标勾选，未达标清空`);
      props.onGateSynced?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "写回排期会门禁失败");
    } finally {
      setSyncingGate(false);
    }
  };

  const confirmPush = async () => {
    if (!pushPreview) return;
    if (pushPreview.needsQaFallback && !qaFallbackPerson) {
      toast.info("请选择测试兜底负责人");
      return;
    }
    setPushing(true);
    try {
      const contact = await fetchPushContact();
      if (!contact) {
        toast.error("无法获取当前用户信息，请确认已登录 WPS");
        return;
      }
      const resolved = await resolvePushRecipients(pushPreview);
      if (resolved.unresolved.length > 0) {
        toast.error(`未找到以下负责人的 WPS 账号：${resolved.unresolved.join("、")}`);
      }
      if (resolved.recipients.length === 0) {
        setPushOpen(false);
        return;
      }
      const result = await sendPushToRecipients(resolved.recipients, pushContext, contact);
      if (result.sent > 0) {
        toast.success(`已向 ${result.sent} 位负责人发送 WPS 消息`);
      }
      if (result.receiptSent) {
        toast.info("推送回执已发到你的 WPS 私信，包含发送对象与结果明细");
      } else {
        toast.warning("推送回执发送失败，请以页面提示为准");
      }
      if (result.failed.length > 0) {
        const detail = result.failed.map((item) => `${item.person}（${item.error}）`).join("；");
        toast.error(`发送失败 ${result.failed.length} 人：${detail}`, { duration: 10000 });
      }
      if (result.sent > 0) setPushOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "推送失败");
    } finally {
      setPushing(false);
    }
  };

  const runOnesSearch = () => {
    const parsed = parseOnesIdQuery(onesId);
    if (!parsed.ok) {
      toast.info(parsed.error);
      return;
    }
    setAppliedOnesId(onesId);
  };
  const resetFilters = () => {
    const yr = props.currentYear ?? 2027;
    setFailGroupBy("team");
    setSelectedFailCriteria([]);
    setSelectedProductLines([]);
    setSelectedOwners([]);
    if (filterTab === "belong") {
      setBelongYear(yr);
      setBelongMonth(1);
    } else if (filterTab === "plan") {
      setPlanYear(yr);
      setPlanMonth(1);
    } else {
      setOnesId("");
      setAppliedOnesId("");
      setOnesYear(yr);
      setOnesMonth(1);
    }
  };

  return (
    <div className="space-y-5">
      {props.loading && (
        <p className="text-sm text-[#64748B]">正在从《政务产研版本管理》拉取需求...</p>
      )}
      <div className="rounded-xl border border-[#E4ECFC] bg-white px-4 py-3 shadow-sm">
        <Tabs value={filterTab} onValueChange={(val) => setFilterTab(val as FilterTab)}>
          <TabsList>
            <TabsTrigger value="belong" className="px-3">按所属月份</TabsTrigger>
            <TabsTrigger value="plan" className="px-3">按规划月份</TabsTrigger>
            <TabsTrigger value="ones" className="px-3">按ONES ID</TabsTrigger>
          </TabsList>
          <TabsContent value="belong" className="mt-3">
            <div className="flex items-end gap-3 flex-wrap">
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#2563EB]">所属月份</p>
                <YearMonthSelect
                  year={belongYear}
                  month={belongMonth}
                  onYearChange={setBelongYear}
                  onMonthChange={setBelongMonth}
                />
              </div>
              <span className="text-sm font-medium text-[#059669] whitespace-nowrap pb-2">
                匹配 {matchedVersions.length} 个版本
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center h-9 px-3 text-sm font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-lg border border-[#E4ECFC] transition-colors shrink-0 self-end"
              >
                重置
              </button>
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-2">
              数据来源：金山文档《政务产研版本管理》「需求管理」表。按「期望带出版本」匹配：含 {belongYY}xx（如 {belongYY}04）或同时含 {belongYY} 与「x月」。例如「后端{belongYear}0409」只算 4 月，不会因日期 09 误入 9 月。自动排除排期结论为「取消」「排期后下车」。「需求-有子需求」「免测技术需求」「WPS协作」「统一平台」统一列为达标。按「所属产品线」分组；工作量仅数字政务事业部负责人计入。
            </p>
          </TabsContent>
          <TabsContent value="plan" className="mt-3">
            <div className="flex items-end gap-3 flex-wrap">
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#2563EB]">规划月份</p>
                <YearMonthSelect
                  year={planYear}
                  month={planMonth}
                  onYearChange={setPlanYear}
                  onMonthChange={setPlanMonth}
                />
              </div>
              <span className="text-sm font-medium text-[#059669] whitespace-nowrap pb-2">
                匹配 {matchedPlanCount} 条需求
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center h-9 px-3 text-sm font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-lg border border-[#E4ECFC] transition-colors shrink-0 self-end"
              >
                重置
              </button>
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-2">
              数据来源：金山文档《政务产研版本管理》。按「规划月度」匹配所选月份（2&3月会同时命中 2月和 3月）。自动排除「取消」「排期后下车」。「需求-有子需求」「免测技术需求」「WPS协作」「统一平台」统一列为达标。按「所属产品线」分组；工作量仅数字政务事业部负责人计入。
            </p>
          </TabsContent>
          <TabsContent value="ones" className="mt-3">
            <OnesQueryPanel
              onesId={onesId}
              appliedOnesId={appliedOnesId}
              matchCount={filtered.length}
              onesYear={onesYear}
              onesMonth={onesMonth}
              onOnesIdChange={setOnesId}
              onOnesYearChange={setOnesYear}
              onOnesMonthChange={setOnesMonth}
              onClear={() => { setOnesId(""); setAppliedOnesId(""); }}
              onSearch={runOnesSearch}
              onReset={resetFilters}
            />
          </TabsContent>
        </Tabs>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard
          label="总数量"
          value={filtered.length}
          tone="blue"
          icon={<ClipboardCheck className="w-5 h-5 text-[#2563EB]" />}
        />
        <SummaryCard
          label="达标"
          value={passed.length}
          tone="green"
          icon={<CheckCircle2 className="w-5 h-5 text-[#059669]" />}
        />
        <SummaryCard
          label="未达标"
          value={failed.length}
          tone="red"
          icon={<XCircle className="w-5 h-5 text-[#DC2626]" />}
        />
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-xs text-[#94A3B8]">排期会准入审计(PM)需求列表 · 未达标可按所属产品线/不合规项分组筛选 · 「写回门禁结果」会把当前筛选的达标勾选、未达标清空到「是否满足排期会门禁」</p>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={syncingGate || filtered.length === 0 || props.loading}
            onClick={writeGateCheckboxes}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
          >
            <ListChecks className="w-4 h-4" />
            {syncingGate ? "写回中…" : "写回门禁结果"}
          </button>
          <button
            type="button"
            disabled={selectedFailedCount === 0}
            onClick={openPushDialog}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
            推送到个人
            {selectedFailedCount > 0 && (
              <span className="ml-0.5 rounded bg-white/20 px-1.5 text-xs">{selectedFailedCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => toast.info("导出当前页：初稿暂未接入真实导出")}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium text-[#1E3A5F] border border-[#CBD5E1] rounded-lg bg-white hover:bg-[#F8FAFC] transition-colors"
          >
            <Download className="w-4 h-4" />
            导出当前页
          </button>
          <button
            type="button"
            onClick={() => toast.info("导出所有页：初稿暂未接入真实导出")}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium text-[#1E3A5F] border border-[#CBD5E1] rounded-lg bg-white hover:bg-[#F8FAFC] transition-colors"
          >
            <Download className="w-4 h-4" />
            导出所有页
          </button>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors"
          >
            <Settings2 className="w-4 h-4" />
            配置审计规则
          </button>
        </div>
      </div>

      <AuditGroup
        title="1. 达标需求"
        count={passed.length}
        passed
        open={passOpen}
        onToggle={() => setPassOpen((v) => !v)}
        rows={passed}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        onDetail={setDetail}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
      />
      <AuditGroup
        title="2. 未达标需求"
        count={displayedFailed.length}
        totalCount={failed.length}
        passed={false}
        open={failOpen}
        onToggle={() => setFailOpen((v) => !v)}
        rows={displayedFailed}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        onDetail={setDetail}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        failView={{
          groupBy: failGroupBy,
          onGroupByChange: setFailGroupBy,
          productLines: selectedProductLines,
          productLineOptions: teamOptions,
          onProductLinesChange: setSelectedProductLines,
          failCriteria: selectedFailCriteria,
          failCriterionOptions: failOptions,
          onFailCriteriaChange: setSelectedFailCriteria,
          owners: selectedOwners,
          ownerOptions: peopleOptions,
          onOwnersChange: setSelectedOwners,
        }}
      />

      <Dialog open={!!detail} onOpenChange={(open) => { if (!open) setDetail(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>
              {detail?.onesId} · {detail?.expectedVersion} · {detail?.month} · 所属项目 {detail?.project} · 所属产品线 {detail?.productLine} · 产品 {detail?.pmOwner}
              {detail?.subRequirementType === SUB_REQ_WITH_CHILDREN && " · 需求-有子需求（自动达标）"}
              {detail && isTechNoTestAutoPass(detail) && " · 免测技术需求（自动达标）"}
              {detail && isWpsCollabAutoPass(detail) && " · WPS协作（自动达标）"}
              {detail && isUnifiedPlatformAutoPass(detail) && " · 统一平台（自动达标）"}
            </DialogDescription>
          </DialogHeader>
          {detail?.subRequirementType === SUB_REQ_WITH_CHILDREN && (
            <p className="text-xs text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">
              该需求为「需求-有子需求」，不参与门禁审计，统一列为达标。
            </p>
          )}
          {detail && isTechNoTestAutoPass(detail) && (
            <p className="text-xs text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">
              该需求为免测技术需求，不参与门禁审计，统一列为达标。
            </p>
          )}
          {detail && isWpsCollabAutoPass(detail) && (
            <p className="text-xs text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">
              该需求属于「WPS协作」，不参与门禁审计，统一列为达标。
            </p>
          )}
          {detail && isUnifiedPlatformAutoPass(detail) && (
            <p className="text-xs text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">
              该需求所属产品线为「统一平台」，不参与门禁审计，统一列为达标。
            </p>
          )}
          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {detail?.criteria.map((c) => (
              <div key={c.name} className="flex items-start justify-between gap-3 rounded-lg border border-[#E4ECFC] px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">{c.name}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">当前 {c.current} · 标准 {c.standard}</p>
                </div>
                <Badge className={c.passed ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"}>
                  {c.passed ? "达标" : "未达标"}
                </Badge>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pushOpen} onOpenChange={(open) => { if (!open && !pushing) { setPushOpen(false); setPushPreview(null); setQaFallbackPerson(""); } }}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>推送到个人</DialogTitle>
            <DialogDescription>
              将通过 WPS 协作向对应负责人发送即时消息，内容为所选未达标需求的不满足原因（{pushMonthLabel}）。
              {pushPreview && pushPreview.skippedPassed > 0 && ` 已跳过 ${pushPreview.skippedPassed} 条达标需求。`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {filterTab === "ones" && (
              <div className="space-y-1.5">
                <Label className="text-sm text-[#0F172A]">排期会月份</Label>
                <YearMonthSelect
                  year={pushYear}
                  month={pushMonth}
                  onYearChange={(year) => applyPushMeetingMonth(year, pushMonth)}
                  onMonthChange={(month) => applyPushMeetingMonth(pushYear, month)}
                />
                <p className="text-[11px] text-[#94A3B8]">按 ONES ID 查询时需指定对应哪一场排期会，将写入推送文案并带出计划日期</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="meeting-date" className="text-sm text-[#0F172A]">排期会日期</Label>
              <Input
                id="meeting-date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                placeholder="未在迭代里程碑中找到，请手动填写"
                className="h-9 text-sm border-[#E4ECFC]"
              />
              <p className="text-[11px] text-[#94A3B8]">来自《迭代里程碑》「需求排期会」的{pushMonth}月计划完成日期，可修改</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meeting-schedule" className="text-sm text-[#0F172A]">排期会日程</Label>
              <Textarea
                id="meeting-schedule"
                value={meetingSchedule}
                onChange={(e) => setMeetingSchedule(e.target.value)}
                placeholder="例如 14:00-16:00 金山会议，链接：https://..."
                className="min-h-16 text-sm border-[#E4ECFC]"
              />
              <p className="text-[11px] text-[#94A3B8]">每次发送前填写，将写入推送文案</p>
            </div>
            {pushPreview?.needsQaFallback && (
              <div className="space-y-1.5">
                <Label className="text-sm text-[#0F172A]">测试兜底负责人</Label>
                <Select
                  value={qaFallbackPerson || null}
                  onValueChange={(val) => applyQaFallback(String(val ?? ""))}
                  items={Object.fromEntries(QA_OWNER_FALLBACK_OPTIONS.map((name) => [name, name]))}
                >
                  <SelectTrigger className="h-9 w-full text-sm border-[#E4ECFC] bg-white">
                    <SelectValue placeholder="请选择肖诗虎或别业创" />
                  </SelectTrigger>
                  <SelectContent>
                    {QA_OWNER_FALLBACK_OPTIONS.map((name) => (
                      <SelectItem key={name} value={name}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-[#94A3B8]">测试负责人为空的不合规项将发给此人，每次推送需手动选择</p>
              </div>
            )}
          </div>
          <div className="space-y-2 max-h-[40vh] overflow-y-auto">
            {pushPreview?.recipients.map((recipient) => (
              <div key={`${recipient.person}-${recipient.userId}`} className="rounded-lg border border-[#E4ECFC] px-3 py-2">
                <p className="text-sm font-medium text-[#0F172A]">
                  {recipient.person}
                  <span className="ml-2 text-xs font-normal text-[#64748B]">{recipient.requirementCount} 条待办项</span>
                </p>
                <p className="text-xs text-[#64748B] mt-1 whitespace-pre-wrap">
                  {formatPushMessagePreview(recipient, pushContext, pushContactName)}
                </p>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={pushing}
              onClick={() => { setPushOpen(false); setPushPreview(null); setQaFallbackPerson(""); }}
              className="h-9 px-4 text-sm font-medium text-[#64748B] border border-[#E4ECFC] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="button"
              disabled={pushing || !pushPreview?.recipients.length || (Boolean(pushPreview?.needsQaFallback) && !qaFallbackPerson)}
              onClick={confirmPush}
              className="h-9 px-4 text-sm font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-lg disabled:opacity-50"
            >
              {pushing ? "发送中…" : `确认发送（${pushPreview?.recipients.length ?? 0} 人）`}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>配置审计规则</DialogTitle>
            <DialogDescription>来自规则文档门禁，数据来自多维表「需求管理」。开发/测试计划工作量仅对所属部门含「数字政务事业部」的负责人计入。初稿仅展示，保存不会写回数据源。</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {DEFAULT_RULES.map((rule, i) => (
              <div key={rule.key} className="rounded-lg border border-[#E4ECFC] px-3 py-2">
                <p className="text-sm text-[#0F172A]">{i + 1}. {rule.label}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{rule.standard}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function YearMonthSelect(props: {
  year: number;
  month: number;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Select value={String(props.year)} onValueChange={(val) => props.onYearChange(Number(val))}>
        <SelectTrigger className="w-[110px] border-[#E4ECFC] h-9 bg-white">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {YEAR_OPTIONS.map((y) => (
            <SelectItem key={y} value={String(y)}>{y}年</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={String(props.month)} onValueChange={(val) => props.onMonthChange(Number(val))}>
        <SelectTrigger className="w-[90px] border-[#E4ECFC] h-9 bg-white">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MONTH_OPTIONS.map((m) => (
            <SelectItem key={m} value={String(m)}>{m}月</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function OnesQueryPanel(props: {
  onesId: string;
  appliedOnesId: string;
  matchCount: number;
  onesYear: number;
  onesMonth: number;
  onOnesIdChange: (value: string) => void;
  onOnesYearChange: (year: number) => void;
  onOnesMonthChange: (month: number) => void;
  onClear: () => void;
  onSearch: () => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-3 flex-wrap">
        <div className="space-y-1 flex-1 min-w-[280px]">
          <p className="text-sm font-medium text-[#2563EB]">ONES ID</p>
          <OnesIdSearch
            onesId={props.onesId}
            setOnesId={props.onOnesIdChange}
            onClear={props.onClear}
            onSearch={props.onSearch}
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-[#2563EB]">排期会月份</p>
          <YearMonthSelect
            year={props.onesYear}
            month={props.onesMonth}
            onYearChange={props.onOnesYearChange}
            onMonthChange={props.onOnesMonthChange}
          />
        </div>
        {props.appliedOnesId.trim() && (
          <span className="text-sm font-medium text-[#059669] whitespace-nowrap pb-2">
            匹配 {props.matchCount} 条需求
          </span>
        )}
        <FilterActions onSearch={props.onSearch} onReset={props.onReset} />
      </div>
      <p className="text-[11px] text-[#94A3B8]">
        在全库需求中按 ONES ID 查询。{ONES_ID_FORMAT_HINT}。不限所属月份与规划月份。推送时使用所选「排期会月份」生成文案并读取对应计划日期。自动排除排期结论为「取消」「排期后下车」。「需求-有子需求」「免测技术需求」「WPS协作」「统一平台」统一列为达标。
      </p>
    </div>
  );
}

function OnesIdSearch(props: {
  onesId: string;
  setOnesId: (value: string) => void;
  onClear: () => void;
  onSearch: () => void;
}) {
  return (
    <div className="relative w-full">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
      <Input
        placeholder="如 2445069、#2445069"
        value={props.onesId}
        onChange={(e) => props.setOnesId(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") props.onSearch(); }}
        className="pl-9 h-9 text-sm border-[#E4ECFC]"
      />
      {props.onesId && (
        <button type="button" onClick={props.onClear} className="absolute right-2 top-1/2 -translate-y-1/2">
          <X className="w-4 h-4 text-[#94A3B8] hover:text-[#64748B]" />
        </button>
      )}
    </div>
  );
}

function FilterActions(props: { onSearch: () => void; onReset: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={props.onSearch}
        className="inline-flex items-center gap-1.5 h-9 px-4 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors shrink-0 self-end"
      >
        查询
      </button>
      <button
        type="button"
        onClick={props.onReset}
        className="inline-flex items-center h-9 px-3 text-sm font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-lg border border-[#E4ECFC] transition-colors shrink-0 self-end"
      >
        重置
      </button>
    </>
  );
}

function SummaryCard(props: {
  label: string;
  value: number;
  tone: "blue" | "green" | "red";
  icon: ReactNode;
}) {
  const tones = {
    blue: "bg-[#EFF6FF] border-[#BFDBFE]",
    green: "bg-[#ECFDF5] border-[#A7F3D0]",
    red: "bg-[#FEF2F2] border-[#FECACA]",
  };
  const valueColor = {
    blue: "text-[#1D4ED8]",
    green: "text-[#047857]",
    red: "text-[#B91C1C]",
  };
  return (
    <Card className={`shadow-sm ${tones[props.tone]}`}>
      <CardContent className="p-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-[#64748B]">{props.label}</p>
          <p className={`text-3xl font-bold mt-1 ${valueColor[props.tone]}`}>{props.value}</p>
        </div>
        <div className="w-11 h-11 rounded-xl bg-white/70 flex items-center justify-center">{props.icon}</div>
      </CardContent>
    </Card>
  );
}

function ChecklistFilter(props: {
  allLabel: string;
  emptyLabel: string;
  options: CountedOption[];
  value: string[];
  onChange: (vals: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = props.value;
  const display = selected.length === 0
    ? props.allLabel
    : selected.length <= 2
      ? selected.join("、")
      : `已选 ${selected.length} 项`;
  const keyword = query.trim().toLowerCase();
  const visible = keyword
    ? props.options.filter((opt) => (
      opt.label.toLowerCase().includes(keyword) || opt.value.toLowerCase().includes(keyword)
    ))
    : props.options;

  const toggle = (v: string) => {
    if (selected.includes(v)) {
      props.onChange(selected.filter((s) => s !== v));
      return;
    }
    props.onChange([...selected, v]);
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={`h-8 px-2.5 text-xs rounded-lg border flex items-center gap-1.5 transition-colors max-w-[200px] ${
              selected.length > 0
                ? "border-[#2563EB]/40 bg-[#F1F5FD] text-[#2563EB]"
                : "border-[#E4ECFC] bg-white text-[#64748B] hover:border-[#CBD5E1]"
            }`}
          />
        }
      >
        <span className="truncate">{display}</span>
        {selected.length > 0 ? (
          <X
            className="w-3.5 h-3.5 shrink-0 hover:text-[#1D4ED8]"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); props.onChange([]); }}
          />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        )}
      </PopoverTrigger>
      <PopoverContent className="bg-white text-[#0F172A] border border-[#E4ECFC] shadow-lg p-1 w-64 gap-0" align="start" side="bottom">
        {props.searchable && props.options.length > 0 && (
          <div className="px-1 pt-1 pb-1.5 border-b border-[#E4ECFC]">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#94A3B8]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={props.searchPlaceholder || "搜索"}
                className="h-8 pl-8 text-xs border-[#E4ECFC]"
              />
            </div>
          </div>
        )}
        <div className="max-h-64 overflow-y-auto overscroll-contain py-0.5">
          {props.options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-[#94A3B8]">{props.emptyLabel}</p>
          ) : visible.length === 0 ? (
            <p className="px-3 py-2 text-sm text-[#94A3B8]">没有匹配项</p>
          ) : (
            visible.map((opt) => {
              const checked = selected.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-[#F8FAFC] ${
                    checked ? "text-[#2563EB] font-medium" : "text-[#0F172A]"
                  }`}
                >
                  <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                    checked ? "bg-[#2563EB] border-[#2563EB]" : "border-[#CBD5E1]"
                  }`}>
                    {checked && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <span className="truncate flex-1 text-left">{opt.label}</span>
                  <span className="text-xs text-[#94A3B8] tabular-nums">{opt.count}</span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AuditGroup(props: {
  title: string;
  count: number;
  totalCount?: number;
  passed: boolean;
  open: boolean;
  onToggle: () => void;
  rows: AuditRequirement[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onDetail: (row: AuditRequirement) => void;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  failView?: {
    groupBy: FailGroupBy;
    onGroupByChange: (value: FailGroupBy) => void;
    productLines: string[];
    productLineOptions: CountedOption[];
    onProductLinesChange: (vals: string[]) => void;
    failCriteria: string[];
    failCriterionOptions: CountedOption[];
    onFailCriteriaChange: (vals: string[]) => void;
    owners: string[];
    ownerOptions: CountedOption[];
    onOwnersChange: (vals: string[]) => void;
  };
}) {
  const groups = groupAuditRows(props.rows, props.failView?.groupBy ?? "team", props.failView?.failCriteria ?? []);
  const ids = [...new Set(props.rows.map((row) => row.id))];
  const allSelected = ids.length > 0 && ids.every((id) => props.selectedIds.includes(id));
  const someSelected = ids.some((id) => props.selectedIds.includes(id));
  const filteredCount = props.totalCount != null && props.totalCount !== props.count;
  const countLabel = filteredCount ? `数量：${props.count} / ${props.totalCount}` : `数量：${props.count}`;

  const toggleAll = () => {
    if (allSelected) {
      props.onSelectedIdsChange(props.selectedIds.filter((id) => !ids.includes(id)));
      return;
    }
    props.onSelectedIdsChange([...new Set([...props.selectedIds, ...ids])]);
  };

  return (
    <Card className="shadow-sm border-[#E4ECFC] overflow-hidden">
      <div className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-[#F8FAFC] border-b border-[#E4ECFC] flex-wrap">
        <button
          type="button"
          onClick={props.onToggle}
          className="flex items-center gap-2 text-left flex-1 min-w-0"
        >
          {props.open ? <ChevronDown className="w-4 h-4 text-[#94A3B8]" /> : <ChevronRight className="w-4 h-4 text-[#94A3B8]" />}
          {props.passed
            ? <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            : <XCircle className="w-4 h-4 text-[#DC2626]" />}
          <span className="text-sm font-semibold text-[#0F172A]">{props.title}</span>
          <Badge className={props.passed ? "bg-emerald-50 text-emerald-600 border-none" : "bg-red-50 text-red-600 border-none"}>
            {countLabel}
          </Badge>
        </button>
        {!props.passed && (
          <label className="inline-flex items-center gap-1.5 text-sm text-[#334155] cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={allSelected}
              disabled={ids.length === 0}
              ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
              onChange={toggleAll}
            />
            一键全选
          </label>
        )}
      </div>
      {props.failView && (
        <div className="px-4 py-2 border-b border-[#E4ECFC] bg-white flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#64748B] shrink-0">分组</span>
            <Select
              value={props.failView.groupBy}
              onValueChange={(val) => props.failView?.onGroupByChange(val as FailGroupBy)}
              items={Object.fromEntries(FAIL_GROUP_BY_OPTIONS.map((opt) => [opt.value, opt.label]))}
            >
              <SelectTrigger className="h-8 w-[148px] text-xs border-[#E4ECFC] bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FAIL_GROUP_BY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="text-xs text-[#64748B] shrink-0">筛选</span>
            <ChecklistFilter
              allLabel="全部所属产品线"
              emptyLabel="暂无所属产品线"
              options={props.failView.productLineOptions}
              value={props.failView.productLines}
              onChange={props.failView.onProductLinesChange}
            />
            <ChecklistFilter
              allLabel="全部不合规项"
              emptyLabel="暂无不合规项"
              options={props.failView.failCriterionOptions}
              value={props.failView.failCriteria}
              onChange={props.failView.onFailCriteriaChange}
            />
            <ChecklistFilter
              allLabel="全部负责人"
              emptyLabel="暂无负责人"
              options={props.failView.ownerOptions}
              value={props.failView.owners}
              onChange={props.failView.onOwnersChange}
              searchable
              searchPlaceholder="搜索负责人"
            />
          </div>
        </div>
      )}
      {props.open && (
        <div>
          {props.rows.length === 0 ? (
            <p className="text-sm text-[#94A3B8] text-center py-8">
              {filteredCount ? "没有命中当前筛选条件的需求" : "暂无需求"}
            </p>
          ) : (
            groups.map((group) => (
              <ProductLineTable
                key={group.key}
                title={group.title}
                badge={group.badge}
                rows={group.rows}
                passed={props.passed}
                hoveredId={props.hoveredId}
                onHover={props.onHover}
                onDetail={props.onDetail}
                selectedIds={props.selectedIds}
                onSelectedIdsChange={props.onSelectedIdsChange}
              />
            ))
          )}
        </div>
      )}
    </Card>
  );
}

function ProductLineTable(props: {
  title: string;
  badge: string;
  rows: AuditRequirement[];
  passed: boolean;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onDetail: (row: AuditRequirement) => void;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ids = props.rows.map((row) => row.id);
  const allSelected = ids.every((id) => props.selectedIds.includes(id));
  const someSelected = ids.some((id) => props.selectedIds.includes(id));

  const toggleAll = () => {
    if (allSelected) {
      props.onSelectedIdsChange(props.selectedIds.filter((id) => !ids.includes(id)));
      return;
    }
    props.onSelectedIdsChange([...new Set([...props.selectedIds, ...ids])]);
  };

  const toggleRow = (id: string) => {
    props.onSelectedIdsChange(
      props.selectedIds.includes(id)
        ? props.selectedIds.filter((item) => item !== id)
        : [...props.selectedIds, id],
    );
  };

  return (
    <div className="border-b border-[#E4ECFC] last:border-b-0">
      <div className="px-4 py-2 bg-[#EEF4FF] flex items-center gap-2 hover:bg-[#E4ECFC] transition-colors">
        {!props.passed && (
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
            onChange={toggleAll}
            aria-label={`全选 ${props.title}`}
          />
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-left flex-1 min-w-0"
          aria-expanded={open}
        >
          {open ? <ChevronDown className="w-4 h-4 text-[#64748B]" /> : <ChevronRight className="w-4 h-4 text-[#64748B]" />}
          <span className="text-sm font-semibold text-[#1E3A5F]">{props.title}</span>
          <Badge className="bg-white text-[#2563EB] border-[#BFDBFE]">{props.badge} · {props.rows.length}</Badge>
        </button>
      </div>
      {open && (
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b-2 border-[#E4ECFC] bg-[#F8FAFC] text-left">
              <th className="py-3 px-3 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                  onChange={toggleAll}
                />
              </th>
              {["#", "需求名称", "产品负责人", "开发负责人", "测试负责人", "不满足原因", "ONES"].map((h) => (
                <th key={h} className="py-3 px-4 font-semibold text-[#0F172A] whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row, i) => {
              const fails = failReasonsByRole(row);
              return (
                <tr
                  key={row.id}
                  onMouseEnter={() => props.onHover(row.id)}
                  onMouseLeave={() => props.onHover(null)}
                  className={`border-b border-[#F1F5FD] align-top transition-colors ${props.hoveredId === row.id ? "bg-[#EFF6FF]" : i % 2 === 0 ? "bg-white hover:bg-[#F8FAFC]" : "bg-[#FAFBFF] hover:bg-[#F8FAFC]"}`}
                >
                  <td className="py-3 px-3">
                    <input type="checkbox" checked={props.selectedIds.includes(row.id)} onChange={() => toggleRow(row.id)} />
                  </td>
                  <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">{i + 1}</td>
                  <td className="py-3 px-4 min-w-[160px]">
                    <button type="button" onClick={() => props.onDetail(row)} className="font-medium text-[#0F172A] text-left hover:text-[#2563EB]">
                      {row.name}
                    </button>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">所属项目 {row.project} · {row.expectedVersion}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#334155]">{row.pmOwner}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#334155]">{row.devOwner}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#334155]">{row.qaOwner}</td>
                  <td className="py-3 px-4 min-w-[360px]">
                    {props.passed || fails.length === 0 ? (
                      <span className="text-xs text-[#94A3B8]">—</span>
                    ) : (
                      <FailReasons blocks={fails} />
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {row.onesUrl ? (
                      <a href={row.onesUrl} target="_blank" rel="noreferrer" className="text-sm text-[#2563EB] hover:underline">
                        链接
                      </a>
                    ) : (
                      <span className="text-xs text-[#94A3B8]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

function FailReasons(props: { blocks: RoleFailBlock[] }) {
  return (
    <div className="space-y-1.5 text-xs leading-6 text-[#0F172A]">
      {props.blocks.map((block) => (
        <p key={block.role}>
          <span className="font-semibold">【{block.role}】</span>
          <span className="font-medium text-[#16A34A]">{block.person}</span>
          <span>：{block.reasons.join("；")}</span>
        </p>
      ))}
    </div>
  );
}
