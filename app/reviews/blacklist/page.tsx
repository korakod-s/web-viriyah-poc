"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "../../api-client";
import { baht, resultBadgeClass, storedProcessKey } from "../../business-data";
import { refreshSidebarBadges } from "../../sidebar-badges";
import {
  BusinessTransferRecord,
  fallbackCaseForRecord,
  formatDateTime,
  statusView,
  toBusinessTransferRecord
} from "../../transfer-records";

type BlacklistDecision = "CLEAR" | "HIGH_RISK" | "REJECT";

function rememberLiveStatus(record: BusinessTransferRecord) {
  if (record.liveKey) {
    sessionStorage.setItem(storedProcessKey(record.requestNo), record.liveKey);
  }
}

function decisionWorkingKey(record: BusinessTransferRecord, decision: BlacklistDecision) {
  return `${record.actionKey}:${decision}`;
}

export default function BlacklistReviewsPage() {
  const [records, setRecords] = useState<BusinessTransferRecord[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [detailKey, setDetailKey] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [workingKey, setWorkingKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const detailRecord = records.find((record) => record.actionKey === detailKey);
  const detailCase = detailRecord ? fallbackCaseForRecord(detailRecord) : null;

  const loadRecords = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError("");

    try {
      const body = await requestJson<Record<string, unknown>[]>(
        "/api/agent-code-transfers/manual-blacklist-reviews",
        { cache: "no-store", signal },
        "ไม่สามารถโหลดรายการตรวจสอบรายชื่อได้"
      );
      const nextRecords = body
        .map(toBusinessTransferRecord)
        .filter((record) => record.actionKey);

      setRecords(nextRecords);
      setSelectedKey((current) =>
        nextRecords.some((record) => record.actionKey === current)
          ? current
          : nextRecords[0]?.actionKey ?? ""
      );
      setDetailKey((current) =>
        nextRecords.some((record) => record.actionKey === current) ? current : ""
      );
      refreshSidebarBadges();
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายการตรวจสอบรายชื่อได้");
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

  function openDetail(record: BusinessTransferRecord) {
    setSelectedKey(record.actionKey);
    setDetailKey(record.actionKey);
    setMessage("");
    setError("");
  }

  function closeDetail() {
    if (!workingKey) {
      setDetailKey("");
    }
  }

  async function complete(record: BusinessTransferRecord, decision: BlacklistDecision) {
    setWorkingKey(decisionWorkingKey(record, decision));
    setMessage("");
    setError("");

    try {
      await requestJson(
        `/api/agent-code-transfers/manual-blacklist-reviews/${record.actionKey}/complete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ decision })
        },
        "ไม่สามารถบันทึกผลตรวจสอบรายชื่อได้"
      );

      setRecords((current) => current.filter((item) => item.actionKey !== record.actionKey));
      setSelectedKey((current) => (current === record.actionKey ? "" : current));
      setDetailKey((current) => (current === record.actionKey ? "" : current));
      setMessage(`บันทึกผลตรวจสอบรายชื่อ ${record.requestNo} แล้ว`);
      rememberLiveStatus(record);
      refreshSidebarBadges();
    } catch (completeError) {
      setError(
        completeError instanceof Error ? completeError.message : "ไม่สามารถบันทึกผลตรวจสอบรายชื่อได้"
      );
    } finally {
      setWorkingKey("");
    }
  }

  return (
    <>
      <div className="content approvals-list-page blacklist-review-page">
        <section className="poc-list-heading">
          <div>
            <h1>ตรวจสอบรายชื่อด้วยตนเอง</h1>
            <p className="page-subtitle">
              ขั้นตอน 2.6 · กรณี AMLO ล่ม · พบ {isLoading ? "-" : records.length} รายการ
            </p>
          </div>
          <div className="topbar-right">
            <button className="btn btn-ghost btn-sm refresh-button" type="button" onClick={() => void loadRecords()}>
              รีเฟรช
            </button>
          </div>
        </section>

        {message ? <div className="alert alert-success">{message}</div> : null}
        {error ? <div className="alert alert-danger">{error}</div> : null}

        <section className="content-grid single-column">
          <div className="card approvals-table-card">
            {isLoading ? (
              <div className="empty-state">
                <div className="empty-icon">LOAD</div>
                <p>กำลังโหลดรายการตรวจสอบรายชื่อด้วยตนเอง</p>
              </div>
            ) : records.length === 0 ? (
              <div className="empty-state">
                <p>ไม่มีรายการรอตรวจสอบรายชื่อด้วยตนเอง</p>
              </div>
            ) : (
              <div className="table-scroll approvals-table-scroll">
                <table className="tbl approvals-table blacklist-review-table">
                  <thead>
                    <tr>
                      <th>เลขเคส</th>
                      <th>ชื่อ-สกุล</th>
                      <th>ทะเบียนรถ</th>
                      <th>ผลิตภัณฑ์</th>
                      <th>ตัวแทนเดิม</th>
                      <th>ตัวแทนใหม่</th>
                      <th>รับรายการ</th>
                      <th>สถานะ</th>
                      <th>การดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => {
                      const fallback = fallbackCaseForRecord(record);
                      const view = statusView(record.businessStatus || "WAIT_MANUAL_BLACKLIST", fallback);

                      return (
                        <tr
                          className={selectedKey === record.actionKey ? "selected-row" : ""}
                          key={record.actionKey}
                          onClick={() => openDetail(record)}
                        >
                          <td>
                            <a
                              className="table-link approval-case-link"
                              href={`/transfers/${record.requestNo}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                rememberLiveStatus(record);
                              }}
                            >
                              {record.requestNo}
                            </a>
                          </td>
                          <td>
                            <div className="approval-customer-name">
                              {record.customerName || fallback.customerName}
                            </div>
                            <div className="approval-chassis">
                              {(record.chassisNumber || fallback.chassisNumber).slice(0, 12)}...
                            </div>
                          </td>
                          <td>{record.registrationNumber || fallback.registrationNumber}</td>
                          <td>{record.productGroup || fallback.product}</td>
                          <td>
                            <span className="transfer-agent-code">
                              {record.sourceAgentCode || fallback.currentAgentId}
                            </span>
                          </td>
                          <td>
                            <span className="transfer-agent-code">
                              {record.targetAgentCode || fallback.targetAgentId}
                            </span>
                          </td>
                          <td>{formatDateTime(record.createdAt)}</td>
                          <td>
                            <span className={resultBadgeClass(view.result)}>{view.title}</span>
                          </td>
                          <td className="table-actions approval-actions">
                            <button
                              className="btn btn-ghost btn-sm"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openDetail(record);
                              }}
                            >
                              ตรวจสอบ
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

      {detailRecord && detailCase ? (
        <div
          className="modal-overlay blacklist-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDetail();
            }
          }}
        >
          <div className="modal-box approval-modal-box blacklist-modal-box" role="dialog" aria-modal="true">
            <div className="modal-header blacklist-detail-header">
              <h3>ตรวจสอบรายชื่อด้วยตนเอง — {detailRecord.requestNo}</h3>
              <button className="modal-close" type="button" onClick={closeDetail} aria-label="ปิด">
                ×
              </button>
            </div>

            <div className="modal-body approval-detail-body blacklist-detail-body">
              <div className="blacklist-aml-banner">
                <div className="blacklist-aml-icon" aria-hidden="true">
                  AMLO
                </div>
                <div>
                  <h4>กรณี AMLO ล่ม — ตรวจสอบด้วยตนเอง</h4>
                  <p>
                    ระบบตรวจสอบรายชื่อภายนอกไม่พร้อมใช้งาน เจ้าหน้าที่ต้องบันทึกผลตรวจสอบก่อนส่งรายการกลับเข้า
                    Gateway ผล Blacklist
                  </p>
                  <div className="approval-risk-tags blacklist-aml-tags">
                    <span>ขั้นตอน 2.6</span>
                    <span>Manual Blacklist Check</span>
                  </div>
                </div>
              </div>

              <div className="approval-detail-grid blacklist-detail-grid">
                <div className="approval-detail-main">
                  <section className="approval-blacklist-card blacklist-identity-card">
                    <div className="approval-card-header blacklist-card-header">
                      <h4>ข้อมูลสำหรับตรวจสอบรายชื่อ</h4>
                      <span className="blacklist-manual-badge">MANUAL</span>
                    </div>
                    <dl className="approval-field-list">
                      <div>
                        <dt>ชื่อ-สกุลผู้เอาประกัน</dt>
                        <dd>{detailRecord.customerName || detailCase.customerName}</dd>
                      </div>
                      <div>
                        <dt>เลขบัตรประชาชน</dt>
                        <dd>{detailCase.idCard}</dd>
                      </div>
                      <div>
                        <dt>ทะเบียนรถ</dt>
                        <dd>{detailRecord.registrationNumber || detailCase.registrationNumber}</dd>
                      </div>
                      <div>
                        <dt>เลขตัวถัง</dt>
                        <dd>{detailRecord.chassisNumber || detailCase.chassisNumber}</dd>
                      </div>
                      <div>
                        <dt>แหล่งข้อมูล</dt>
                        <dd>AMLO / รายชื่อเฝ้าระวัง</dd>
                      </div>
                      <div>
                        <dt>รับรายการ</dt>
                        <dd>{formatDateTime(detailRecord.createdAt)}</dd>
                      </div>
                      <div className="approval-field-full">
                        <dt>เหตุผลที่ต้องตรวจสอบด้วยตนเอง</dt>
                        <dd>AMLO API ไม่พร้อมใช้งาน รายการนี้จึงถูกส่งมายังเจ้าหน้าที่ตรวจสอบรายชื่อ</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="approval-policy-card">
                    <h4>สรุปข้อมูลกรมธรรม์</h4>
                    <div className="approval-policy-grid">
                      <div>
                        <span>เลขกรมธรรม์</span>
                        <strong>{detailRecord.policyId || detailCase.policyNo}</strong>
                      </div>
                      <div>
                        <span>รถยนต์</span>
                        <strong>{detailCase.carModel}</strong>
                      </div>
                      <div>
                        <span>เบี้ยเสนอ</span>
                        <strong>{baht(detailRecord.newPremium ?? detailCase.newPremium)}</strong>
                      </div>
                      <div>
                        <span>ทุนประกัน</span>
                        <strong>{baht(detailRecord.newSumInsured ?? detailCase.newSumInsured)}</strong>
                      </div>
                      <div>
                        <span>ตัวแทนเดิม</span>
                        <strong>{detailRecord.sourceAgentCode || detailCase.currentAgentId}</strong>
                      </div>
                      <div>
                        <span>ตัวแทนใหม่</span>
                        <strong>{detailRecord.targetAgentCode || detailCase.targetAgentId}</strong>
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="approval-decision-panel blacklist-decision-panel">
                  <div className="blacklist-decision-note">
                    <span>ผลตรวจสอบด้วยตนเอง</span>
                    <strong>เลือกผลที่ตรงกับการตรวจสอบรายชื่อ</strong>
                    <small>
                      ผลนี้จะถูกส่งกลับเข้า Gateway ผล Blacklist เพื่อให้ BPMN เดินงานต่อไปตามเงื่อนไข
                    </small>
                  </div>

                  <div className="approval-decision-actions blacklist-decision-actions">
                    <button
                      className="btn btn-success"
                      type="button"
                      onClick={() => void complete(detailRecord, "CLEAR")}
                      disabled={workingKey === decisionWorkingKey(detailRecord, "CLEAR")}
                    >
                      {workingKey === decisionWorkingKey(detailRecord, "CLEAR")
                        ? "กำลังบันทึก..."
                        : "ไม่พบใน Blacklist"}
                    </button>
                    <button
                      className="btn btn-primary"
                      type="button"
                      onClick={() => void complete(detailRecord, "HIGH_RISK")}
                      disabled={workingKey === decisionWorkingKey(detailRecord, "HIGH_RISK")}
                    >
                      {workingKey === decisionWorkingKey(detailRecord, "HIGH_RISK")
                        ? "กำลังบันทึก..."
                        : "พบ High Risk"}
                    </button>
                    <button
                      className="btn btn-danger blacklist-reject-decision"
                      type="button"
                      onClick={() => void complete(detailRecord, "REJECT")}
                      disabled={workingKey === decisionWorkingKey(detailRecord, "REJECT")}
                    >
                      {workingKey === decisionWorkingKey(detailRecord, "REJECT")
                        ? "กำลังบันทึก..."
                        : "พบ Blacklist / ห้ามดำเนินการ"}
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
