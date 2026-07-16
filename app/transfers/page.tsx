"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "../api-client";
import { allTransferCases, resultBadgeClass } from "../business-data";
import {
  BusinessTransferRecord,
  fallbackCaseForRecord,
  statusView,
  toBusinessTransferRecord
} from "../transfer-records";

const WAITING_STATUSES = new Set([
  "WAIT_HIGH_RISK_APPROVAL",
  "WAIT_MANUAL_BLACKLIST",
  "WAIT_MANUAL_QUOTE",
  "WAIT_MANUAL_QUOTE_ESCALATED"
]);

function fallbackRecords(): BusinessTransferRecord[] {
  return allTransferCases.map((item) => ({
    actionKey: "",
    liveKey: "",
    requestNo: item.requestNo,
    customerName: item.customerName,
    registrationNumber: item.registrationNumber,
    chassisNumber: item.chassisNumber,
    policyId: item.policyNo,
    policyType: item.policyType,
    productGroup: item.product,
    sourceAgentCode: item.currentAgentId,
    targetAgentCode: item.targetAgentId,
    blacklistStatus: "",
    receiptNo: "",
    businessStatus: "",
    outcome: "",
    warningPremium: item.warningPremium,
    newPremium: item.newPremium,
    originalNewPremium: item.newPremium,
    warningSumInsured: item.warningSumInsured,
    newSumInsured: item.newSumInsured,
    originalNewSumInsured: item.newSumInsured,
    policyExpiryDate: "",
    renewalAllowedDate: "",
    createdAt: "",
    updatedAt: "",
    endedAt: "",
    autoApproveAt: ""
  }));
}

function transferStatus(record: BusinessTransferRecord) {
  return record.outcome || record.businessStatus;
}

function isWaiting(record: BusinessTransferRecord) {
  return WAITING_STATUSES.has(transferStatus(record));
}

function isHighRiskPending(record: BusinessTransferRecord) {
  return transferStatus(record) === "WAIT_HIGH_RISK_APPROVAL";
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

function expiryDisplay(record: BusinessTransferRecord) {
  const fallback = fallbackCaseForRecord(record);
  const value = record.policyExpiryDate || fallback.coverEnd;
  const daysLeft = daysUntilExpiry(record.policyExpiryDate);

  if (daysLeft === null) {
    return { label: value || "-", urgent: false };
  }

  return {
    label: daysLeft < 0 ? `เลยกำหนด ${Math.abs(daysLeft)} วัน` : `อีก ${daysLeft} วัน`,
    urgent: daysLeft <= 30
  };
}

function timerLabel(record: BusinessTransferRecord, nowMs: number) {
  if (!isHighRiskPending(record)) {
    return "-";
  }

  const autoApproveAtMs = Date.parse(record.autoApproveAt);

  if (Number.isNaN(autoApproveAtMs)) {
    return "-";
  }

  const remainingMs = Math.max(0, autoApproveAtMs - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${hours}:${minutes}:${seconds}`;
}

export default function TransfersPage() {
  const [records, setRecords] = useState<BusinessTransferRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadRecords = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError("");

    try {
      const body = await requestJson<Record<string, unknown>[]>(
        "/api/agent-code-transfers",
        { cache: "no-store", signal },
        "ไม่สามารถโหลดรายการได้"
      );
      setRecords(body.map(toBusinessTransferRecord));
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setRecords(fallbackRecords());
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายการได้");
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadRecords(controller.signal);
    return () => controller.abort();
  }, [loadRecords]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, []);

  const waitingCount = records.filter(isWaiting).length;
  const autoApproveCount = records.filter(isHighRiskPending).length;

  return (
    <>
      <div className="content transfers-list-page">
        <section className="poc-list-heading">
          <div>
            <h1>รายการเลขรับแจ้ง</h1>
            <p className="page-subtitle">
              {/* ขั้นตอน 2.3.1 · AMLO Blacklist Review · พบ {isLoading ? "-" : records.length} รายการ */}
            </p>
          </div>
          <div className="topbar-right">
            <button className="btn btn-ghost btn-sm refresh-button" type="button" onClick={() => void loadRecords()}>
              รีเฟรช
            </button>
          </div>
        </section>

        {error ? <div className="alert alert-danger">{error} กำลังแสดงข้อมูลตัวอย่าง</div> : null}

        <section className="card transfers-table-card">
          {isLoading ? (
            <div className="empty-state">
              <div className="empty-icon">LOAD</div>
              <p>กำลังโหลดรายการเลขรับแจ้ง</p>
            </div>
          ) : records.length === 0 ? (
            <div className="empty-state">
              <p>ไม่มีรายการเลขรับแจ้ง</p>
            </div>
          ) : (
            <div className="table-scroll transfers-table-scroll">
              <table className="tbl transfers-table">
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
                    <th>รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const fallback = fallbackCaseForRecord(record);
                    const status = transferStatus(record);
                    const view = statusView(
                      status,
                      fallback,
                      record.renewalAllowedDate,
                      Boolean(record.sourceAgentCode && record.sourceAgentCode === record.targetAgentCode)
                    );
                    const expiry = expiryDisplay(record);
                    const targetAgentCode = record.targetAgentCode || fallback.targetAgentId;
                    const highRiskPending = isHighRiskPending(record);

                    return (
                      <tr key={record.requestNo}>
                        <td>
                          <a className="table-link transfer-case-link" href={`/transfers/${record.requestNo}`}>
                            {record.requestNo}
                          </a>
                        </td>
                        <td>
                          <div className="transfer-customer-name">
                            {record.customerName || fallback.customerName}
                          </div>
                          <div className="transfer-chassis">
                            {(record.chassisNumber || fallback.chassisNumber).slice(0, 12)}...
                          </div>
                        </td>
                        <td>{record.registrationNumber || fallback.registrationNumber}</td>
                        <td>{record.productGroup || fallback.product}</td>
                        <td>
                          <span className="transfer-agent-code">{targetAgentCode}</span>
                        </td>
                        <td>
                          <span className={expiry.urgent ? "transfer-expiry urgent" : "transfer-expiry"}>
                            {expiry.label}
                          </span>
                        </td>
                        <td>
                          <span className={highRiskPending ? "badge badge-gold" : resultBadgeClass(view.result)}>
                            {highRiskPending ? "🕐 รอพิจารณา" : view.title}
                          </span>
                        </td>
                        <td>
                          <span className={highRiskPending ? "transfer-timer active" : "transfer-timer"}>
                            {timerLabel(record, nowMs)}
                          </span>
                        </td>
                        <td className="table-actions">
                          <a className="btn btn-ghost btn-sm" href={`/transfers/${record.requestNo}`}>
                            🔍 ดูรายละเอียด
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="transfers-metric-grid" aria-label="สรุปรายการเลขรับแจ้ง">
          <div className="card transfers-metric-card">
            <span>รายการทั้งหมด</span>
            <strong>{records.length}</strong>
          </div>
          <div className="card transfers-metric-card warn">
            <span>รอพิจารณา</span>
            <strong>{waitingCount}</strong>
          </div>
          <div className="card transfers-metric-card danger">
            <span>Auto-Approve ใน 48 ชม.</span>
            <strong>{autoApproveCount}</strong>
          </div>
        </section>
      </div>
    </>
  );
}
