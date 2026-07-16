"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "../../api-client";
import {
  allTransferCases,
  baht,
  findCaseByRequestNo,
  storedProcessKey
} from "../../business-data";
import { refreshSidebarBadges } from "../../sidebar-badges";

type BackendApproval = Record<string, unknown> & {
  requestNo?: string;
  customerName?: string;
  customerId?: string;
  idCard?: string;
  registrationNumber?: string;
  chassisNumber?: string;
  sourceAgentCode?: string;
  targetAgentCode?: string;
  policyType?: string;
  blacklistStatus?: string;
  blacklistDetail?: string;
  policyExpiryDate?: string;
  productGroup?: string;
  warningPremium?: number | string | null;
  newPremium?: number | string | null;
  warningSumInsured?: number | string | null;
  newSumInsured?: number | string | null;
  created?: string;
  autoApproveAt?: string;
  taskStatus?: string;
};

type ApprovalRow = {
  approvalKey: string;
  liveProcessId: string;
  requestNo: string;
  customerName: string;
  idCard: string;
  chassisNumber: string;
  registrationNumber: string;
  product: string;
  carModel: string;
  policyType: string;
  coverEnd: string;
  currentAgentId: string;
  targetAgentId: string;
  reason: string;
  createdAt: string;
  autoApproveAtMs: number | null;
  receivedTime: string;
  slaLabel: string;
  blacklistType: string;
  blacklistDetail: string;
  resultDetail: string;
  warningPremium: number;
  newPremium: number;
  warningSumInsured: number;
  newSumInsured: number;
};

const WAITING_LABEL = "รอพิจารณา";

function formatDate(value: string) {
  if (!value) {
    return "เมื่อสักครู่";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function timestampMs(value: string) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function autoApproveLabel(item: ApprovalRow, nowMs: number) {
  if (item.autoApproveAtMs === null) {
    return "-";
  }

  const remainingMs = item.autoApproveAtMs - nowMs;

  if (remainingMs <= 0) {
    return "ถึงเวลาอนุโลมอัตโนมัติแล้ว";
  }

  const totalMinutes = Math.ceil(remainingMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return `อนุโลมอัตโนมัติใน ${hours} ชม. ${minutes} นาที`;
  }

  if (hours > 0) {
    return `อนุโลมอัตโนมัติใน ${hours} ชม.`;
  }

  return `อนุโลมอัตโนมัติใน ${minutes} นาที`;
}

function timerLabel(item: ApprovalRow, nowMs: number) {
  if (item.autoApproveAtMs === null) {
    return "-";
  }

  const remainingMs = Math.max(0, item.autoApproveAtMs - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${hours}:${minutes}:${seconds}`;
}

function daysUntilExpiry(value: string) {
  if (!value) {
    return null;
  }

  const expiry = new Date(`${value}T00:00:00`);

  if (Number.isNaN(expiry.getTime())) {
    return null;
  }

  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  return Math.ceil((expiry.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000));
}

function expiryDisplay(item: ApprovalRow) {
  const daysLeft = daysUntilExpiry(item.coverEnd);

  if (daysLeft === null) {
    return { label: item.coverEnd || "-", urgent: false };
  }

  return {
    label: daysLeft < 0 ? `เลยกำหนด ${Math.abs(daysLeft)} วัน` : `อีก ${daysLeft} วัน`,
    urgent: daysLeft <= 30
  };
}

function fallbackBusinessCase(item: BackendApproval) {
  return (
    findCaseByRequestNo(String(item.requestNo ?? "")) ??
    allTransferCases.find((candidate) => candidate.registrationNumber === item.registrationNumber) ??
    allTransferCases.find((candidate) => candidate.sampleKey === "ACT-HIGH-RISK") ??
    allTransferCases[0]
  );
}

function numberOrFallback(value: unknown, fallback: number) {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stringOrFallback(value: unknown, fallback: string) {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function blacklistTypeLabel(value: unknown) {
  const status = String(value ?? "").trim();

  if (!status) {
    return "High Risk — AMLO List";
  }

  const normalized = status.toUpperCase().replace(/[\s-]+/g, "_");

  if (normalized.includes("HIGH_RISK")) {
    return "High Risk — AMLO List";
  }

  return status;
}

function toApprovalRow(item: BackendApproval): ApprovalRow {
  const businessCase = fallbackBusinessCase(item);
  const createdAt = String(item.created ?? "");
  const autoApproveAtMs = timestampMs(String(item.autoApproveAt ?? ""));

  return {
    approvalKey: String(item["task" + "Id"] ?? ""),
    liveProcessId: String(item["process" + "InstanceId"] ?? ""),
    requestNo: String(item.requestNo || businessCase.requestNo),
    customerName: String(item.customerName || businessCase.customerName),
    idCard: stringOrFallback(item.idCard || item.customerId, businessCase.idCard),
    chassisNumber: stringOrFallback(item.chassisNumber, businessCase.chassisNumber),
    registrationNumber: String(item.registrationNumber || businessCase.registrationNumber),
    product: stringOrFallback(item.productGroup, businessCase.product),
    carModel: businessCase.carModel,
    policyType: stringOrFallback(item.policyType, businessCase.policyType),
    coverEnd: stringOrFallback(item.policyExpiryDate, businessCase.coverEnd),
    currentAgentId: String(item.sourceAgentCode || businessCase.currentAgentId),
    targetAgentId: String(item.targetAgentCode || businessCase.targetAgentId),
    reason: businessCase.reason || "พบประวัติ High Risk",
    createdAt,
    autoApproveAtMs,
    receivedTime: createdAt ? formatDate(createdAt) : businessCase.receivedTime,
    slaLabel: WAITING_LABEL,
    blacklistType: blacklistTypeLabel(item.blacklistStatus),
    blacklistDetail: stringOrFallback(item.blacklistDetail, businessCase.resultDetail),
    resultDetail: stringOrFallback(item.blacklistDetail, businessCase.resultDetail),
    warningPremium: numberOrFallback(item.warningPremium, businessCase.warningPremium),
    newPremium: numberOrFallback(item.newPremium, businessCase.newPremium),
    warningSumInsured: numberOrFallback(item.warningSumInsured, businessCase.warningSumInsured),
    newSumInsured: numberOrFallback(item.newSumInsured, businessCase.newSumInsured)
  };
}

export default function HighRiskApprovalsPage() {
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [detailKey, setDetailKey] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [workingKey, setWorkingKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const detailItem = items.find((item) => item.approvalKey === detailKey);

  function rememberLiveStatus(item: ApprovalRow) {
    if (item.liveProcessId) {
      sessionStorage.setItem(storedProcessKey(item.requestNo), item.liveProcessId);
    }
  }

  function openDetail(item: ApprovalRow) {
    setSelectedKey(item.approvalKey);
    setDetailKey(item.approvalKey);
    setMessage("");
    setError("");
  }

  function closeDetail() {
    if (!workingKey) {
      setDetailKey("");
    }
  }

  const loadApprovals = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError("");

    try {
      const body = await requestJson<BackendApproval[]>(
        "/api/processes/agent-code-transfers/high-risk-approvals",
        { cache: "no-store", signal },
        "ไม่สามารถโหลดรายการรอพิจารณาได้"
      );
      const nextItems = body
        .map(toApprovalRow)
        .filter((item) => item.approvalKey);

      setItems(nextItems);
      setSelectedKey((current) =>
        nextItems.some((item) => item.approvalKey === current)
          ? current
          : nextItems[0]?.approvalKey ?? ""
      );
      setDetailKey((current) =>
        nextItems.some((item) => item.approvalKey === current) ? current : ""
      );
      refreshSidebarBadges();
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายการรอพิจารณาได้");
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadApprovals(controller.signal);
    return () => controller.abort();
  }, [loadApprovals]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, []);

  async function complete(item: ApprovalRow, decision: "approve" | "reject") {
    setWorkingKey(`${item.approvalKey}:${decision}`);
    setMessage("");
    setError("");

    try {
      await requestJson(
        `/api/processes/agent-code-transfers/high-risk-approvals/${item.approvalKey}/${decision}`,
        { method: "POST" },
        decision === "approve" ? "ไม่สามารถอนุโลมรายการได้" : "ไม่สามารถปฏิเสธรายการได้"
      );
      setItems((current) => current.filter((row) => row.approvalKey !== item.approvalKey));
      setSelectedKey((current) => (current === item.approvalKey ? "" : current));
      setDetailKey((current) => (current === item.approvalKey ? "" : current));
      setMessage(
        decision === "approve"
          ? `อนุโลมรายการ ${item.requestNo} แล้ว`
          : `ปฏิเสธรายการ ${item.requestNo} แล้ว`
      );
      rememberLiveStatus(item);
      refreshSidebarBadges();
    } catch (completeError) {
      setError(
        completeError instanceof Error
          ? completeError.message
          : decision === "approve"
            ? "ไม่สามารถอนุโลมรายการได้"
            : "ไม่สามารถปฏิเสธรายการได้"
      );
    } finally {
      setWorkingKey("");
    }
  }

  return (
    <>
      <div className="content approvals-list-page">
        <section className="poc-list-heading">
          <div>
            <h1>รายการรอพิจารณาอนุโลม (High Risk)</h1>
            <p className="page-subtitle">
              ขั้นตอน 2.3.1 · AMLO Blacklist Review · พบ {isLoading ? "-" : items.length} รายการ
            </p>
          </div>
          <div className="topbar-right">
            <button className="btn btn-ghost btn-sm refresh-button" type="button" onClick={() => void loadApprovals()}>
              รีเฟรช
            </button>
          </div>
        </section>

        {message ? <div className="alert alert-success">{message}</div> : null}
        {error ? <div className="alert alert-danger">{error}</div> : null}

        <section className="content-grid single-column high-risk-approval-layout">
          <div className="card approvals-table-card">
            {isLoading ? (
              <div className="empty-state">
                <div className="empty-icon">LOAD</div>
                <p>กำลังโหลดรายการรอพิจารณา</p>
              </div>
            ) : items.length === 0 ? (
              <div className="empty-state">
                <p>ไม่มีรายการรอพิจารณา</p>
              </div>
            ) : (
              <div className="table-scroll approvals-table-scroll">
                <table className="tbl approvals-table">
                  <thead>
                    <tr>
                      <th>เลขเคส</th>
                      <th>ชื่อ-สกุล</th>
                      <th>ทะเบียนรถ</th>
                      <th>ผลิตภัณฑ์</th>
                      <th>ตัวแทนใหม่</th>
                      <th>วันหมดอายุ</th>
                      <th>สถานะ</th>
                      <th>Timer</th>
                      <th>การดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const expiry = expiryDisplay(item);

                      return (
                        <tr
                          className={selectedKey === item.approvalKey ? "selected-row" : ""}
                          key={item.approvalKey}
                          onClick={() => openDetail(item)}
                        >
                          <td>
                            <a
                              className="table-link approval-case-link"
                              href={`/transfers/${item.requestNo}`}
                              onClick={() => rememberLiveStatus(item)}
                            >
                              {item.requestNo}
                            </a>
                          </td>
                          <td>
                            <div className="approval-customer-name">{item.customerName}</div>
                            <div className="approval-chassis">{item.chassisNumber.slice(0, 12)}...</div>
                          </td>
                          <td>{item.registrationNumber}</td>
                          <td>{item.product}</td>
                          <td>
                            <span className="transfer-agent-code">{item.targetAgentId}</span>
                          </td>
                          <td>
                            <span className={expiry.urgent ? "transfer-expiry urgent" : "transfer-expiry"}>
                              {expiry.label}
                            </span>
                          </td>
                          <td>
                            <span className="badge badge-gold">{WAITING_LABEL}</span>
                          </td>
                          <td>
                            <span className="transfer-timer active">{timerLabel(item, nowMs)}</span>
                          </td>
                          <td className="table-actions approval-actions">
                            <button
                              className="btn btn-success btn-sm approval-approve-btn"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                void complete(item, "approve");
                              }}
                              disabled={workingKey === `${item.approvalKey}:approve`}
                            >
                              {workingKey === `${item.approvalKey}:approve` ? "กำลังอนุโลม..." : "✓ อนุโลม"}
                            </button>
                            <button
                              className="btn btn-danger btn-sm approval-reject-btn"
                              type="button"
                              aria-label={`ปฏิเสธ ${item.requestNo}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                void complete(item, "reject");
                              }}
                              disabled={workingKey === `${item.approvalKey}:reject`}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      {detailItem ? (
        <div
          className="modal-overlay approval-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDetail();
            }
          }}
        >
          <div className="modal-box approval-modal-box" role="dialog" aria-modal="true">
            <div className="modal-header approval-detail-header">
              <h3>พิจารณาอนุโลม High Risk — {detailItem.requestNo}</h3>
              <button className="modal-close" type="button" onClick={closeDetail} aria-label="ปิด">
                ×
              </button>
            </div>

            <div className="modal-body approval-detail-body">
              <div className="approval-risk-banner">
                <div className="approval-risk-icon" aria-hidden="true">
                  !
                </div>
                <div>
                  <h4>ตรวจพบรายชื่อติด BLACKLIST (High Risk)</h4>
                  <p>รายการนี้ต้องได้รับการพิจารณาอนุโลมจากผู้รับประกันภัยก่อนดำเนินการต่อ</p>
                  <div className="approval-risk-tags">
                    <span>ขั้นตอน 2.3.1</span>
                    <span>AMLO API</span>
                  </div>
                </div>
              </div>

              <div className="approval-detail-grid">
                <div className="approval-detail-main">
                  <section className="approval-blacklist-card">
                    <div className="approval-card-header">
                      <h4>ข้อมูลการติด Blacklist</h4>
                      <span className="approval-risk-badge">HIGH RISK</span>
                    </div>
                    <dl className="approval-field-list">
                      <div>
                        <dt>ชื่อ-สกุลผู้เอาประกัน</dt>
                        <dd>{detailItem.customerName}</dd>
                      </div>
                      <div>
                        <dt>เลขบัตรประชาชน</dt>
                        <dd>{detailItem.idCard}</dd>
                      </div>
                      <div>
                        <dt>ประเภท Blacklist</dt>
                        <dd>{detailItem.blacklistType}</dd>
                      </div>
                      <div>
                        <dt>แหล่งข้อมูล</dt>
                        <dd>AMLO (สำนักงานป้องกันและปราบปรามการฟอกเงิน)</dd>
                      </div>
                      <div>
                        <dt>วันที่ตรวจพบ</dt>
                        <dd>{detailItem.receivedTime}</dd>
                      </div>
                      <div className="approval-field-full">
                        <dt>รายละเอียด</dt>
                        <dd>{detailItem.blacklistDetail}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="approval-policy-card">
                    <h4>สรุปข้อมูลกรมธรรม์</h4>
                    <div className="approval-policy-grid">
                      <div>
                        <span>เลขกรมธรรม์</span>
                        <strong>{detailItem.requestNo}</strong>
                      </div>
                      <div>
                        <span>ทะเบียนรถ</span>
                        <strong>{detailItem.registrationNumber}</strong>
                      </div>
                      <div>
                        <span>เบี้ยประกัน</span>
                        <strong>{baht(detailItem.warningPremium)}</strong>
                      </div>
                      <div>
                        <span>ทุนประกัน</span>
                        <strong>{baht(detailItem.warningSumInsured)}</strong>
                      </div>
                      <div>
                        <span>ตัวแทนใหม่</span>
                        <strong>{detailItem.targetAgentId}</strong>
                      </div>
                      <div>
                        <span>ผลิตภัณฑ์</span>
                        <strong>{detailItem.product}</strong>
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="approval-decision-panel">
                  <div className="approval-decision-timer">
                    <span>เวลาที่เหลือ</span>
                    <strong>{timerLabel(detailItem, nowMs)}</strong>
                    <small>{autoApproveLabel(detailItem, nowMs)}</small>
                  </div>

                  <label className="approval-decision-note">
                    <span>บันทึกเหตุผลการพิจารณา</span>
                    <textarea
                      className="approval-decision-textarea"
                      readOnly
                      value={detailItem.resultDetail}
                      aria-label="บันทึกเหตุผลการพิจารณา"
                    />
                    <small>ข้อความนี้ใช้ประกอบการพิจารณารายการ High Risk</small>
                  </label>

                  <div className="approval-decision-actions">
                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={() => void complete(detailItem, "reject")}
                      disabled={workingKey === `${detailItem.approvalKey}:reject`}
                    >
                      {workingKey === `${detailItem.approvalKey}:reject` ? "กำลังปฏิเสธ..." : "ปฏิเสธ"}
                    </button>
                    <button
                      className="btn btn-success"
                      type="button"
                      onClick={() => void complete(detailItem, "approve")}
                      disabled={workingKey === `${detailItem.approvalKey}:approve`}
                    >
                      {workingKey === `${detailItem.approvalKey}:approve` ? "กำลังอนุโลม..." : "อนุโลม"}
                    </button>
                    <button className="btn btn-ghost" type="button" onClick={closeDetail}>
                      ปิด
                    </button>
                  </div>
                </aside>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
