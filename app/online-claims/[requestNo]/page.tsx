"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { CSSProperties, useCallback, useEffect, useState } from "react";
import { requestJson } from "../../api-client";
import {
  CLAIM_TYPES,
  OnlineClaimRecord,
  channelLabel,
  claimStatus,
  claimStatusMeta,
  claimTypeInfo,
  formatClaimDateTime,
  routeLabel,
  toOnlineClaimRecord
} from "../online-claim-api";

const C = {
  navy: "#16387f",
  gold: "#f5b21d",
  green: "#1e8a5b",
  danger: "#c0392b",
  purple: "#7a5cb8",
  text: "#15213b",
  muted: "#8a93a8",
  label: "#48526b",
  border: "#e4e8f2",
  soft: "#f8fafd"
};

type OpenTask = {
  taskId: string;
  taskDefinitionKey: string;
  name: string;
};

// A claim is parked at one user task at a time, so its type is unambiguous from the wait status.
// The open task lives on the claim record (current_task_key), so we read it straight off the record
// instead of querying Camunda — no /tasks call, no polling.
const STATUS_TASK_KEYS: Record<string, string> = {
  WAITING_MANUAL_COVERAGE: "ut_manualCoverageReview",
  WAITING_DUPLICATE_REVIEW: "ut_duplicateReview",
  WAITING_MORE_INFO: "ut_moreInfo",
  WAITING_CASE_REVIEW: "ut_claimCaseReview"
};

function openTaskFromRecord(record: OnlineClaimRecord): OpenTask | null {
  if (!record.currentTaskKey) {
    return null;
  }
  const taskDefinitionKey = STATUS_TASK_KEYS[record.businessStatus];
  if (!taskDefinitionKey) {
    return null;
  }
  return {
    taskId: record.currentTaskKey,
    taskDefinitionKey,
    name: record.currentTaskName || taskDefinitionKey
  };
}

type Decision = {
  title: string;
  hint: string;
  approveLabel: string;
  approveVars: Record<string, unknown>;
  rejectLabel?: string;
  rejectVars?: Record<string, unknown>;
};

// Maps each online-claim user task to its approve/reject completion variables (from the BPMN gateways).
const TASK_DECISIONS: Record<string, Decision> = {
  ut_manualCoverageReview: {
    title: "รอตรวจสอบความคุ้มครอง (Manual)",
    hint: "ระบบตรวจความคุ้มครองไม่สำเร็จ — เจ้าหน้าที่พิจารณาว่ากรมธรรม์ยังคุ้มครองหรือไม่",
    approveLabel: "✓ อนุมัติ — ยังคุ้มครอง",
    approveVars: { coverageApproved: true },
    rejectLabel: "✕ ปฏิเสธ — สิ้นสุดคุ้มครอง",
    rejectVars: { coverageApproved: false }
  },
  ut_duplicateReview: {
    title: "รอตรวจสอบการเคลมซ้ำ",
    hint: "เจ้าหน้าที่ตรวจสอบว่าเป็นการแจ้งซ้ำหรือไม่ ก่อนขอเลขรับแจ้ง FNOL",
    approveLabel: "✓ ยืนยันไม่ซ้ำ · ดำเนินการต่อ",
    approveVars: { duplicateDetected: false }
  }
};

const cardStyle: CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.border}`,
  borderRadius: "14px",
  boxShadow: "0 1px 3px rgba(20,40,90,.05)",
  padding: "22px 24px",
  marginBottom: "16px"
};

type StepState = "pass" | "fail" | "pending" | "idle";

const STEP_STYLE: Record<StepState, { bg: string; border: string; icon: string; iconBg: string; badge: string; badgeColor: string; badgeBg: string }> = {
  pass: { bg: "#f1f9f4", border: "#cfe9da", icon: "✓", iconBg: C.green, badge: "ผ่าน", badgeColor: C.green, badgeBg: "#e7f5ee" },
  fail: { bg: "#fdf2f1", border: "#f3d2cd", icon: "✕", iconBg: C.danger, badge: "ไม่ผ่าน", badgeColor: C.danger, badgeBg: "#fbe9e7" },
  pending: { bg: "#fdf3e2", border: "#f0dcae", icon: "…", iconBg: C.gold, badge: "รอตรวจสอบ", badgeColor: "#c9821a", badgeBg: "#fdf3e2" },
  idle: { bg: C.soft, border: "#eef1f7", icon: "•", iconBg: "#c6d0e8", badge: "-", badgeColor: C.muted, badgeBg: "#eef1f7" }
};

export default function OnlineClaimDetailPage() {
  const params = useParams<{ requestNo: string }>();
  const requestNo = decodeURIComponent(params.requestNo);

  const [record, setRecord] = useState<OnlineClaimRecord | null>(null);
  const [task, setTask] = useState<OpenTask | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  const [message, setMessage] = useState("");
  const [selectedVersion, setSelectedVersion] = useState(0);
  const [settleTicks, setSettleTicks] = useState(0);

  const load = useCallback(async (showLoading = true, signal?: AbortSignal) => {
    if (showLoading) {
      setIsLoading(true);
    }
    setError("");
    try {
      const body = await requestJson<Record<string, unknown>>(
        `/api/online-claims/${encodeURIComponent(requestNo)}`,
        { cache: "no-store", signal },
        "ไม่พบรายการเคลมนี้"
      );
      const nextRecord = toOnlineClaimRecord(body);
      setRecord(nextRecord);
      setTask(openTaskFromRecord(nextRecord));
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายละเอียดได้");
    } finally {
      if (showLoading && !signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [requestNo]);

  useEffect(() => {
    const controller = new AbortController();
    void load(true, controller.signal);
    return () => controller.abort();
  }, [load]);

  // Open tasks come from our own DB (task listeners keep it in sync), so no polling is needed to
  // show the approve/reject panel. We only refresh briefly AFTER an officer action, because the
  // process then advances asynchronously — a bounded settle, not a background poll.
  useEffect(() => {
    if (settleTicks <= 0 || !record) {
      return;
    }
    const status = claimStatus(record);
    const terminal =
      status === "COMPLETED" ||
      status === "COVERAGE_EXPIRED" ||
      status === "ROUTED_ONSITE" ||
      status === "ROUTED_VCALL";
    if (terminal) {
      setSettleTicks(0);
      return;
    }
    const timer = setTimeout(() => {
      setSettleTicks((ticks) => ticks - 1);
      void load(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [settleTicks, record, load]);

  async function refresh() {
    setIsRefreshing(true);
    setMessage("");
    setSettleTicks(0);
    try {
      await load(false);
    } finally {
      setIsRefreshing(false);
    }
  }

  async function decide(kind: "approve" | "reject", variables: Record<string, unknown>, successMessage?: string) {
    if (!task) {
      return;
    }
    setWorking(kind);
    setMessage("");
    setError("");
    try {
      await requestJson(
        `/api/online-claims/tasks/${task.taskId}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ variables })
        },
        "ดำเนินการไม่สำเร็จ กรุณาลองใหม่"
      );
      setMessage(successMessage ?? (kind === "approve" ? "อนุมัติรายการแล้ว" : "ปฏิเสธรายการแล้ว"));
      await load(false);
      setSettleTicks(4); // process advances async after completing — refresh a few times until it settles
    } catch (decideError) {
      setError(decideError instanceof Error ? decideError.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setWorking("");
    }
  }

  if (isLoading) {
    return (
      <div className="content">
        <div className="empty-state">
          <div className="empty-icon">LOAD</div>
          <p>กำลังโหลดรายละเอียดเคลม</p>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="content">
        <DetailToolbar isRefreshing={isRefreshing} onRefresh={() => void refresh()} />
        <div className="alert alert-danger" style={{ marginTop: "16px" }}>{error || "ไม่พบรายการเคลมนี้"}</div>
      </div>
    );
  }

  const status = claimStatus(record);
  const meta = claimStatusMeta(status);
  const claimType = claimTypeInfo(record.claimTypeCode);
  const decision = task ? TASK_DECISIONS[task.taskDefinitionKey] : undefined;

  // Non-STP case routing: show the center panel while parked at ut_claimCaseReview (interactive), during
  // the brief NON_STP hop before the task is created, and at the ROUTED_* terminals (chosen center).
  const caseReviewOpen = task?.taskDefinitionKey === "ut_claimCaseReview";
  const showNonStp =
    caseReviewOpen ||
    record.businessStatus === "NON_STP" ||
    record.businessStatus === "ROUTED_ONSITE" ||
    record.businessStatus === "ROUTED_VCALL";

  const coverageStep = coverageStepState(record, task);
  const dataStep = dataStepState(record, task);
  const dupStep = duplicateStepState(record, task);

  return (
    <div className="content">
    <div className="content-wrapper">
      <DetailToolbar
        isRefreshing={isRefreshing}
        refreshDisabled={Boolean(working)}
        onRefresh={() => void refresh()}
      />

      {message ? <div className="alert alert-success" style={{ marginTop: "12px" }}>{message}</div> : null}
      {error ? <div className="alert alert-danger" style={{ marginTop: "12px" }}>{error}</div> : null}

      {/* Header + process timeline */}
      <section style={{ ...cardStyle, marginTop: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "20px", fontWeight: 700, color: C.text }}>{record.requestNo}</div>
            <div style={{ fontSize: "12.5px", color: C.muted, marginTop: "4px" }}>
              {record.driverName || "-"} · {record.registrationNumber || "-"} · แจ้งผ่าน {channelLabel(record.channel)}
            </div>
          </div>
          <span className="badge badge-blue">
            {record.claimTypeCode}{claimType ? ` · ${claimType.name}` : ""}
          </span>
        </div>

        <div style={{ marginTop: "18px", display: "flex", flexDirection: "column", gap: "10px" }}>
          <StepRow n="3.2" title="ตรวจสอบความคุ้มครอง" detail={coverageStep.detail} state={coverageStep.state} />
          <StepRow n="3.3" title="ตรวจสอบความถูกต้องข้อมูล" detail={dataStep.detail} state={dataStep.state} />
          {dataStep.state === "pending" ? (
            <a
              href={`/online-claims/${encodeURIComponent(requestNo)}/more-info`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                alignSelf: "flex-start",
                marginLeft: "40px",
                marginTop: "-2px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "9px 14px",
                borderRadius: "9px",
                background: "#fff8ec",
                border: `1px solid ${C.gold}`,
                color: "#8a5a12",
                fontSize: "13px",
                fontWeight: 600,
                textDecoration: "none"
              }}
            >
              🔗 ลิงก์ที่ส่งให้ลูกค้า (จำลองการกดจากลูกค้า) → กรอกข้อมูลเพิ่มเติม
            </a>
          ) : null}
          {task?.taskDefinitionKey === "ut_duplicateReview" ? (
            <DuplicateVersionPanel
              versions={duplicateVersions(record)}
              selected={selectedVersion}
              onSelect={setSelectedVersion}
              working={working}
              onProceed={() => void decide("approve", { duplicateDetected: false })}
            />
          ) : (
            <StepRow n="3.4" title="ตรวจสอบการเคลมซ้ำ (Versioning)" detail={dupStep.detail} state={dupStep.state} />
          )}
        </div>
      </section>

      {/* 3.6 STP decision matrix */}
      <section style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ fontSize: "15px", fontWeight: 700, color: C.text }}>3.6 พิจารณา STP ตามประเภทค่าสินไหม</div>
          <span className={`badge ${claimType?.stp ? "badge-green" : "badge-orange"}`}>
            {claimType?.stp ? "อนุมัติ STP อัตโนมัติ" : "ไม่เข้า STP → ส่งศูนย์/พิจารณา"}
          </span>
        </div>
        <div className="table-scroll">
          <table className="tbl online-claim-stp-table">
            <colgroup>
              <col style={{ width: "110px" }} />
              <col />
              <col style={{ width: "90px" }} />
            </colgroup>
            <thead>
              <tr>
                <th>ประเภท</th>
                <th>ความเสียหาย</th>
                <th style={{ textAlign: "right" }}>STP</th>
              </tr>
            </thead>
            <tbody>
              {CLAIM_TYPES.map((type) => {
                const current = type.code === record.claimTypeCode;
                return (
                  <tr key={type.code} style={current ? { background: "#eef4ff" } : undefined}>
                    <td style={{ fontWeight: current ? 700 : 500, color: current ? C.navy : C.label }}>{type.code}</td>
                    <td>
                      {type.name}
                      {type.note ? <span style={{ color: "#c9821a", fontSize: "11.5px" }}> · {type.note}</span> : null}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: type.stp ? C.green : C.muted }}>
                      {type.stp ? "STP" : "Manual"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: "12px", fontSize: "12.5px", color: C.label, background: C.soft, borderRadius: "8px", padding: "10px 12px" }}>
          รถคันนี้: <b>กลุ่มผลิตภัณฑ์ {record.productGroup || "-"}</b> · คู่กรณี {record.counterpartyType || "-"} — {record.claimTypeCode}{" "}
          {claimType?.stp ? "อนุมัติ STP (เข้าเงื่อนไข ✓)" : "ส่งเจ้าหน้าที่พิจารณาค่าสินไหม"}
        </div>
      </section>

      {/* Action panel (open task) or outcome. Duplicate review is handled inline in step 3.4. */}
      {task?.taskDefinitionKey === "ut_manualCoverageReview" && decision ? (
        <section style={{ ...cardStyle, border: "1px solid #f0dcae", background: "#fffdf7" }}>
          <div style={{ fontSize: "15px", fontWeight: 700, color: C.text }}>{decision.title}</div>
          <div style={{ fontSize: "12.5px", color: C.muted, margin: "4px 0 16px" }}>{decision.hint}</div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-success"
              disabled={Boolean(working)}
              onClick={() => void decide("approve", decision.approveVars)}
            >
              {working === "approve" ? "กำลังดำเนินการ..." : decision.approveLabel}
            </button>
            {decision.rejectLabel ? (
              <button
                type="button"
                className="btn btn-danger"
                disabled={Boolean(working)}
                onClick={() => void decide("reject", decision.rejectVars ?? {})}
              >
                {working === "reject" ? "กำลังดำเนินการ..." : decision.rejectLabel}
              </button>
            ) : null}
          </div>
        </section>
      ) : status === "COMPLETED" ? (
        <StpOutcome record={record} />
      ) : showNonStp ? (
        <NonStpOutcome
          record={record}
          caseReviewOpen={caseReviewOpen}
          working={working}
          onPick={(caseType) =>
            void decide(
              "approve",
              { caseType },
              caseType === "vcall" ? "ส่งเคลมเข้า V-Call Online แล้ว" : "ส่งเคลมเข้าศูนย์ On-site แล้ว"
            )
          }
        />
      ) : status === "COVERAGE_EXPIRED" ? (
        <CoverageExpiredOutcome record={record} />
      ) : task?.taskDefinitionKey === "ut_duplicateReview" ? null : (
        <section style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className={`badge ${meta.badge}`}>{meta.label}</span>
            <span style={{ fontSize: "13px", color: C.label }}>
              {record.route ? `เส้นทาง ${routeLabel(record.route)}` : ""}
              {record.fnolNo ? ` · FNOL ${record.fnolNo}` : ""}
              {task ? ` · งานที่รอ: ${task.name}` : ""}
            </span>
          </div>
        </section>
      )}
    </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link className="btn btn-ghost btn-sm" href="/online-claims/queue">
      ‹ กลับคิวเคลม
    </Link>
  );
}

function DetailToolbar({
  isRefreshing,
  refreshDisabled = false,
  onRefresh
}: {
  isRefreshing: boolean;
  refreshDisabled?: boolean;
  onRefresh: () => void;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
      <BackLink />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={isRefreshing || refreshDisabled}
        onClick={onRefresh}
        aria-label="รีเฟรชข้อมูลเคลม"
      >
        <span aria-hidden="true" style={{ display: "inline-block", marginRight: "5px" }}>↻</span>
        {isRefreshing ? "กำลังรีเฟรช..." : "รีเฟรชข้อมูล"}
      </button>
    </div>
  );
}

function StepRow({ n, title, detail, state }: { n: string; title: string; detail: string; state: StepState }) {
  const s = STEP_STYLE[state];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 14px", borderRadius: "10px", background: s.bg, border: `1px solid ${s.border}` }}>
      <div style={{ width: "24px", height: "24px", borderRadius: "50%", flex: "none", background: s.iconBg, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", fontWeight: 700 }}>
        {s.icon}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: "13.5px", fontWeight: 700, color: C.text }}>{n} {title}</div>
        {detail ? <div style={{ fontSize: "12px", color: C.muted, marginTop: "2px" }}>{detail}</div> : null}
      </div>
      <span style={{ fontSize: "12px", fontWeight: 600, color: s.badgeColor, background: s.badgeBg, padding: "3px 10px", borderRadius: "20px" }}>
        {s.badge}
      </span>
    </div>
  );
}

function StpOutcome({ record }: { record: OnlineClaimRecord }) {
  return (
    <section style={cardStyle}>
      <div style={{ fontSize: "15px", fontWeight: 700, color: C.text, marginBottom: "14px" }}>✓ อนุมัติผ่าน STP — ออกเอกสารอัตโนมัติ</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <div style={{ padding: "14px 16px", background: C.soft, borderRadius: "12px" }}>
          <div style={{ fontSize: "11.5px", color: C.muted }}>เลขรับแจ้ง FNOL</div>
          <div style={{ fontSize: "16px", fontWeight: 700, color: C.navy, marginTop: "4px" }}>{record.fnolNo || "-"}</div>
        </div>
        <div style={{ padding: "14px 16px", background: C.soft, borderRadius: "12px" }}>
          <div style={{ fontSize: "11.5px", color: C.muted }}>เอกสาร อบ.</div>
          <div style={{ fontSize: "16px", fontWeight: 700, color: C.text, marginTop: "4px" }}>{record.requiredDocuments || "-"}</div>
        </div>
      </div>
      <div style={{ marginTop: "12px", fontSize: "12.5px", color: C.label }}>
        เลขรับแจ้งอุบัติเหตุ: <b>{record.accidentNoticeNo || "-"}</b> · สถานะ FNOL: {record.fnolStatus || "-"}
      </div>
    </section>
  );
}

type ClaimVersion = { id: string; at: string; channel: string; dup: boolean };

// Illustrative duplicate submissions. The backend does not yet persist claim versions,
// so these are synthesized from the record for the officer's "pick the real event" step.
function duplicateVersions(record: OnlineClaimRecord): ClaimVersion[] {
  const base = record.createdAt ? new Date(record.createdAt) : new Date();
  const later = new Date(base.getTime() + 12 * 60000);
  const channel = record.channel || "Web";
  return [
    { id: `${record.requestNo}-v1`, at: base.toISOString(), channel, dup: false },
    { id: `${record.requestNo}-v2`, at: later.toISOString(), channel, dup: true }
  ];
}

function DuplicateVersionPanel({
  versions,
  selected,
  onSelect,
  onProceed,
  working
}: {
  versions: ClaimVersion[];
  selected: number;
  onSelect: (index: number) => void;
  onProceed: () => void;
  working: string;
}) {
  return (
    <div style={{ padding: "14px 16px", borderRadius: "10px", background: "#fdf3e2", border: "1px solid #f0dcae" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
        <span style={{ fontSize: "18px" }}>⚠️</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "13.5px", fontWeight: 700, color: C.text }}>3.4 ตรวจสอบการเคลมซ้ำ (Versioning)</div>
          <div style={{ fontSize: "12px", color: "#9a7430", marginTop: "2px" }}>
            พบการแจ้งเลขเคลมซ้ำด้วยเลขกรมธรรม์ — จนท. ต้องเลือกรายการที่ตรงเหตุการณ์จริง
          </div>
        </div>
        <span style={{ fontSize: "10.5px", fontWeight: 600, color: "#9a7430", background: "#fcecc9", padding: "3px 8px", borderRadius: "20px", flex: "none" }}>
          ข้อมูลจำลอง
        </span>
      </div>
      <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
        {versions.map((version, index) => {
          const active = selected === index;
          return (
            <button
              key={version.id}
              type="button"
              onClick={() => onSelect(index)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "11px 13px",
                borderRadius: "10px",
                cursor: "pointer",
                fontFamily: "inherit",
                textAlign: "left",
                background: "#fff",
                border: `1px solid ${active ? C.navy : "#eadfbe"}`
              }}
            >
              <span
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  border: `2px solid ${active ? C.navy : "#c6d0e8"}`,
                  background: active ? C.navy : "#fff",
                  flex: "none"
                }}
              />
              <span style={{ fontSize: "12.5px", fontWeight: 700, color: C.text }}>{version.id}</span>
              <span style={{ fontSize: "12px", color: C.muted, marginLeft: "auto" }}>
                {formatClaimDateTime(version.at)} · {channelLabel(version.channel)}
                {version.dup ? " (ซ้ำ)" : ""}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: "12px" }}>
        <button type="button" className="btn btn-success btn-sm" disabled={Boolean(working)} onClick={onProceed}>
          {working ? "กำลังดำเนินการ..." : "✓ ยืนยันรายการนี้ · ดำเนินการต่อ"}
        </button>
      </div>
    </div>
  );
}

function NonStpOutcome({
  record,
  caseReviewOpen,
  working,
  onPick
}: {
  record: OnlineClaimRecord;
  caseReviewOpen: boolean;
  working: string;
  onPick: (caseType: string) => void;
}) {
  const centers = [
    { caseType: "onsite", terminal: "ROUTED_ONSITE", icon: "🚗", title: "ส่งศูนย์ On-site", sub: "เจ้าหน้าที่ลงพื้นที่ตรวจสอบ" },
    { caseType: "vcall", terminal: "ROUTED_VCALL", icon: "📹", title: "V-Call Online", sub: "วิดีโอคอลตรวจสอบทางไกล" }
  ];
  const busy = Boolean(working);
  return (
    <section style={cardStyle}>
      <div style={{ fontSize: "15px", fontWeight: 700, color: C.text, marginBottom: "4px" }}>
        ส่ง FNOL + เจ้าหน้าที่พิจารณา / ส่งศูนย์
      </div>
      <div style={{ fontSize: "12.5px", color: C.muted, marginBottom: "14px" }}>
        {caseReviewOpen ? "เลือกช่องทางส่งเคลมให้เจ้าหน้าที่ดำเนินการต่อ" : "รายการนี้ไม่เข้า STP — ส่งเจ้าหน้าที่พิจารณา / ศูนย์"}
      </div>
      <div style={{ padding: "14px 16px", background: C.soft, borderRadius: "12px", marginBottom: "14px" }}>
        <div style={{ fontSize: "11.5px", color: C.muted }}>เลขรับแจ้ง FNOL</div>
        <div style={{ fontSize: "16px", fontWeight: 700, color: C.navy, marginTop: "4px" }}>{record.fnolNo || "-"}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        {centers.map((center) => {
          const chosen = record.businessStatus === center.terminal;
          const border = chosen ? C.green : caseReviewOpen ? C.navy : C.border;
          const inner = (
            <>
              <div style={{ fontSize: "18px" }}>{center.icon}</div>
              <div style={{ fontSize: "13.5px", fontWeight: 700, color: C.text, marginTop: "6px" }}>{center.title}</div>
              <div style={{ fontSize: "12px", color: C.muted, marginTop: "2px" }}>{center.sub}</div>
              {chosen ? <div style={{ fontSize: "12px", fontWeight: 700, color: C.green, marginTop: "8px" }}>✓ ส่งแล้ว</div> : null}
            </>
          );
          const boxStyle = {
            padding: "16px",
            border: `1px solid ${border}`,
            borderRadius: "12px",
            textAlign: "left" as const,
            background: "#fff",
            width: "100%",
            fontFamily: "inherit",
            opacity: !caseReviewOpen && !chosen && record.businessStatus !== "NON_STP" ? 0.55 : 1
          };
          return caseReviewOpen ? (
            <button
              key={center.caseType}
              type="button"
              disabled={busy}
              onClick={() => onPick(center.caseType)}
              style={{ ...boxStyle, cursor: busy ? "not-allowed" : "pointer" }}
            >
              {inner}
              <div style={{ fontSize: "12px", fontWeight: 700, color: C.navy, marginTop: "8px" }}>
                {busy ? "กำลังดำเนินการ..." : "เลือกช่องทางนี้ →"}
              </div>
            </button>
          ) : (
            <div key={center.caseType} style={boxStyle}>
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CoverageExpiredOutcome({ record }: { record: OnlineClaimRecord }) {
  const steps = [
    { icon: "📵", text: "ยุติกระบวนการที่ขั้นตรวจสอบความคุ้มครอง (3.2) — ยังไม่ออกเลขรับแจ้ง FNOL" },
    { icon: "📧", text: "แจ้งผู้เอาประกันภัยว่ากรมธรรม์สิ้นสุดความคุ้มครอง ณ วันที่เกิดเหตุ" },
    { icon: "🔁", text: "แนะนำตรวจสอบ/ต่ออายุกรมธรรม์ หากต้องการความคุ้มครองต่อเนื่อง" }
  ];
  return (
    <section style={{ ...cardStyle, border: "1px solid #f3d2cd", background: "#fdf2f1" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            flex: "none",
            background: C.danger,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "20px",
            fontWeight: 700
          }}
        >
          ✕
        </div>
        <div>
          <div style={{ fontSize: "15px", fontWeight: 700, color: "#a5281c" }}>ความคุ้มครองสิ้นสุด — ไม่สามารถรับแจ้งเคลม</div>
          <div style={{ fontSize: "12.5px", color: "#9a5a52", marginTop: "3px", lineHeight: 1.5 }}>
            กรมธรรม์ <b>{record.policyNo || "-"}</b> สิ้นสุดความคุ้มครองก่อนวันเกิดเหตุ ระบบจึงยุติกระบวนการที่ขั้นตรวจสอบความคุ้มครอง
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", margin: "16px 0" }}>
        <div style={{ padding: "12px 14px", background: "#fff", borderRadius: "12px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: "11.5px", color: C.muted }}>วันเวลาที่เกิดเหตุ</div>
          <div style={{ fontSize: "14px", fontWeight: 700, color: C.text, marginTop: "3px" }}>
            {record.incidentAt ? formatClaimDateTime(record.incidentAt) : "-"}
          </div>
        </div>
        <div style={{ padding: "12px 14px", background: "#fff", borderRadius: "12px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: "11.5px", color: C.muted }}>สถานะความคุ้มครอง</div>
          <div style={{ fontSize: "14px", fontWeight: 700, color: C.danger, marginTop: "3px" }}>หมดอายุ (Expired)</div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {steps.map((item) => (
          <div
            key={item.text}
            style={{ display: "flex", gap: "10px", alignItems: "center", fontSize: "12.5px", color: C.label, background: "#fff", border: `1px solid ${C.border}`, borderRadius: "10px", padding: "10px 13px" }}
          >
            <span style={{ fontSize: "15px" }}>{item.icon}</span>
            {item.text}
          </div>
        ))}
      </div>
    </section>
  );
}

// ---- step-state derivation from the flat read model ----

// True once the token is downstream of coverage/validation/duplicate (so those steps passed).
function progressed(record: OnlineClaimRecord): boolean {
  return Boolean(
    record.fnolNo ||
      record.route ||
      record.businessStatus === "COMPLETED" ||
      record.businessStatus === "NON_STP" ||
      record.businessStatus === "PROCESSING" ||
      record.businessStatus === "WAITING_DUPLICATE_REVIEW"
  );
}

function coverageStepState(record: OnlineClaimRecord, task: OpenTask | null): { state: StepState; detail: string } {
  if (record.coverageStatus === "COVERAGE_EXPIRED" || claimStatus(record) === "COVERAGE_EXPIRED") {
    return { state: "fail", detail: "ความคุ้มครองสิ้นสุด / ไม่อนุมัติความคุ้มครอง" };
  }
  if (task?.taskDefinitionKey === "ut_manualCoverageReview") {
    return { state: "pending", detail: "รอเจ้าหน้าที่ตรวจสอบความคุ้มครอง" };
  }
  if (record.coverageStatus === "COVERAGE_ACTIVE") {
    return { state: "pass", detail: `กรมธรรม์ ${record.policyNo || "-"} ยังคงความคุ้มครอง` };
  }
  if (progressed(record)) {
    return { state: "pass", detail: "อนุมัติความคุ้มครองโดยเจ้าหน้าที่" };
  }
  return { state: "idle", detail: "" };
}

function dataStepState(record: OnlineClaimRecord, task: OpenTask | null): { state: StepState; detail: string } {
  if (task?.taskDefinitionKey === "ut_moreInfo") {
    return { state: "pending", detail: "รอลูกค้าให้ข้อมูลเพิ่มเติม" };
  }
  if (record.coverageStatus === "COVERAGE_ACTIVE" || progressed(record)) {
    return { state: "pass", detail: "ข้อมูลครบถ้วนถูกต้อง" };
  }
  return { state: "idle", detail: "" };
}

function duplicateStepState(record: OnlineClaimRecord, task: OpenTask | null): { state: StepState; detail: string } {
  if (task?.taskDefinitionKey === "ut_duplicateReview") {
    return { state: "pending", detail: "รอเจ้าหน้าที่ตรวจสอบการเคลมซ้ำ" };
  }
  if (progressed(record)) {
    return { state: "pass", detail: "ไม่พบการแจ้งซ้ำ" };
  }
  return { state: "idle", detail: "" };
}
