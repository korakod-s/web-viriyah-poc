"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "../../api-client";
import { baht, resultBadgeClass, storedProcessKey } from "../../business-data";
import { refreshSidebarBadges } from "../../sidebar-badges";
import {
  BusinessTransferRecord,
  fallbackCaseForRecord,
  statusView,
  toBusinessTransferRecord
} from "../../transfer-records";

type QuoteDecision = "APPROVE" | "REJECT";

type QuoteValues = {
  warningPremium: number;
  warningSumInsured: number;
  newPremium: number;
  newSumInsured: number;
  originalNewPremium: number;
  originalNewSumInsured: number;
};

function rememberLiveStatus(record: BusinessTransferRecord) {
  if (record.liveKey) {
    sessionStorage.setItem(storedProcessKey(record.requestNo), record.liveKey);
  }
}

function quoteValues(record: BusinessTransferRecord): QuoteValues {
  const fallback = fallbackCaseForRecord(record);
  const warningPremium = record.warningPremium ?? fallback.warningPremium ?? 0;
  const warningSumInsured = record.warningSumInsured ?? fallback.warningSumInsured ?? 0;
  const newPremium = record.newPremium ?? fallback.newPremium ?? 0;
  const newSumInsured = record.newSumInsured ?? fallback.newSumInsured ?? 0;

  return {
    warningPremium,
    warningSumInsured,
    newPremium,
    newSumInsured,
    originalNewPremium: record.originalNewPremium ?? newPremium,
    originalNewSumInsured: record.originalNewSumInsured ?? newSumInsured
  };
}

function differenceMark(value: number, baseline: number) {
  if (value > baseline) {
    return <span className="quote-delta up">↑</span>;
  }

  if (value < baseline) {
    return <span className="quote-delta down">↓</span>;
  }

  return null;
}

export default function QuoteReviewsPage() {
  const [records, setRecords] = useState<BusinessTransferRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [workingKey, setWorkingKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editingKey, setEditingKey] = useState("");
  const [quotePremiumInput, setQuotePremiumInput] = useState("");
  const [quoteSumInput, setQuoteSumInput] = useState("");
  const editingRecord = records.find((record) => record.actionKey === editingKey);
  const editingCase = editingRecord ? fallbackCaseForRecord(editingRecord) : null;
  const editingValues = editingRecord ? quoteValues(editingRecord) : null;
  const enteredNewPremium = Number(quotePremiumInput);
  const enteredNewSumInsured = Number(quoteSumInput);
  const quotePremiumPass =
    editingValues !== null &&
    Number.isFinite(enteredNewPremium) &&
    enteredNewPremium > editingValues.warningPremium;
  const quoteSumPass =
    editingValues !== null &&
    Number.isFinite(enteredNewSumInsured) &&
    enteredNewSumInsured >= editingValues.warningSumInsured;

  const loadRecords = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError("");

    try {
      const body = await requestJson<Record<string, unknown>[]>(
        "/api/agent-code-transfers/manual-quote-reviews",
        { cache: "no-store", signal },
        "ไม่สามารถโหลดรายการเสนอราคาได้"
      );
      const nextRecords = body
        .map(toBusinessTransferRecord)
        .filter((record) => record.actionKey);

      setRecords(nextRecords);
      setEditingKey((current) =>
        nextRecords.some((record) => record.actionKey === current) ? current : ""
      );
      refreshSidebarBadges();
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายการเสนอราคาได้");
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

  function openReview(record: BusinessTransferRecord) {
    const values = quoteValues(record);
    setEditingKey(record.actionKey);
    setQuotePremiumInput(String(values.newPremium));
    setQuoteSumInput(String(values.newSumInsured));
    setMessage("");
    setError("");
  }

  function closeReview() {
    if (!workingKey) {
      setEditingKey("");
    }
  }

  async function complete(record: BusinessTransferRecord, decision: QuoteDecision) {
    setWorkingKey(`${record.actionKey}:${decision}`);
    setMessage("");
    setError("");

    if (
      decision === "APPROVE" &&
      (!Number.isFinite(enteredNewPremium) ||
        enteredNewPremium <= 0 ||
        !Number.isFinite(enteredNewSumInsured) ||
        enteredNewSumInsured <= 0)
    ) {
      setWorkingKey("");
      setError("Please enter positive new premium and new sum insured before approval.");
      return;
    }

    try {
      await requestJson(
        `/api/agent-code-transfers/manual-quote-reviews/${record.actionKey}/complete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(
            decision === "APPROVE"
              ? { decision, newPremium: enteredNewPremium, newSumInsured: enteredNewSumInsured }
              : { decision }
          )
        },
        "ไม่สามารถบันทึกผลเสนอราคาได้"
      );

      setRecords((current) => current.filter((item) => item.actionKey !== record.actionKey));
      setEditingKey("");
      setMessage(`บันทึกผลเสนอราคา ${record.requestNo} แล้ว`);
      rememberLiveStatus(record);
      refreshSidebarBadges();
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : "ไม่สามารถบันทึกผลเสนอราคาได้");
    } finally {
      setWorkingKey("");
    }
  }

  return (
    <>
      <div className="content quote-review-page">
        <section className="poc-list-heading">
          <div>
            <h1>เช็คเบี้ย / เสนอราคา</h1>
            <p className="page-subtitle">
              ขั้นตอน 2.4.2 · Agent Validation · พบ {isLoading ? "-" : records.length} รายการ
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

        <section className="card quote-table-card">
          {isLoading ? (
            <div className="empty-state">
              <div className="empty-icon">LOAD</div>
              <p>กำลังโหลดรายการเสนอราคา</p>
            </div>
          ) : records.length === 0 ? (
            <div className="empty-state">
              <p>ไม่มีรายการรอเสนอราคา</p>
            </div>
          ) : (
            <div className="table-scroll quote-table-scroll">
              <table className="tbl quote-review-table">
                <thead>
                  <tr>
                    <th>เลขเคส</th>
                    <th>ชื่อ-สกุล / ทะเบียน</th>
                    <th>ผลิตภัณฑ์</th>
                    <th>เบี้ยใบเตือน</th>
                    <th>เบี้ยเสนอ</th>
                    <th>ทุนใบเตือน</th>
                    <th>ทุนเสนอ</th>
                    <th>สถานะ</th>
                    <th>ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const fallback = fallbackCaseForRecord(record);
                    const values = quoteValues(record);
                    const view = statusView("WAIT_MANUAL_QUOTE", fallback);

                    return (
                      <tr key={record.actionKey} onClick={() => openReview(record)}>
                        <td>
                          <a
                            className="table-link quote-case-link"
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
                          <div className="quote-customer">{record.customerName || fallback.customerName}</div>
                          <div className="quote-registration">
                            {record.registrationNumber || fallback.registrationNumber}
                          </div>
                        </td>
                        <td>{record.productGroup || fallback.product}</td>
                        <td className="quote-money">{baht(values.warningPremium)}</td>
                        <td className="quote-money quote-offer">
                          {baht(values.newPremium)} {differenceMark(values.newPremium, values.warningPremium)}
                        </td>
                        <td className="quote-money">{baht(values.warningSumInsured)}</td>
                        <td className="quote-money quote-offer">
                          {baht(values.newSumInsured)}{" "}
                          {differenceMark(values.newSumInsured, values.warningSumInsured)}
                        </td>
                        <td>
                          <span className={resultBadgeClass(view.result)}>{view.title}</span>
                        </td>
                        <td className="table-actions">
                          <button
                            className="btn btn-ghost btn-sm"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openReview(record);
                            }}
                          >
                            ✎ แก้ไข
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {editingRecord && editingCase && editingValues ? (
        <div
          className="modal-overlay quote-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeReview();
            }
          }}
        >
          <div className="modal-box quote-modal-box" role="dialog" aria-modal="true">
            <div className="modal-header">
              <h3>เช็คเบี้ย – {editingRecord.requestNo}</h3>
              <button className="modal-close" type="button" onClick={closeReview} aria-label="ปิด">
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="quote-modal-meta">
                <div>
                  <div className="kv-label">ชื่อ-สกุล</div>
                  <div className="kv-value">{editingRecord.customerName || editingCase.customerName}</div>
                </div>
                <div>
                  <div className="kv-label">ทะเบียน</div>
                  <div className="kv-value">
                    {editingRecord.registrationNumber || editingCase.registrationNumber}
                  </div>
                </div>
              </div>

              <table className="cmp-tbl quote-cmp-table">
                <thead>
                  <tr>
                    <th>รายการ</th>
                    <th>ใบเตือน</th>
                    <th>เสนอใหม่</th>
                    <th>ผล</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>เบี้ยประกัน</td>
                    <td>{baht(editingValues.warningPremium)}</td>
                    <td className={quotePremiumPass ? "cmp-good" : "cmp-bad"}>
                      {baht(Number.isFinite(enteredNewPremium) ? enteredNewPremium : 0)}
                    </td>
                    <td className={quotePremiumPass ? "cmp-good" : "cmp-bad"}>
                      {quotePremiumPass ? "ผ่าน" : "ต่ำกว่า"}
                    </td>
                  </tr>
                  <tr>
                    <td>ทุนประกัน</td>
                    <td>{baht(editingValues.warningSumInsured)}</td>
                    <td className={quoteSumPass ? "cmp-good" : "cmp-bad"}>
                      {baht(Number.isFinite(enteredNewSumInsured) ? enteredNewSumInsured : 0)}
                    </td>
                    <td className={quoteSumPass ? "cmp-good" : "cmp-bad"}>
                      {quoteSumPass ? "ผ่าน" : "ต่ำกว่า"}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="form-grid single quote-modal-form">
                <label>
                  <span className="form-label">แก้ไขเบี้ยประกัน</span>
                  <input
                    className="form-control"
                    inputMode="decimal"
                    min="0"
                    type="number"
                    value={quotePremiumInput}
                    onChange={(event) => setQuotePremiumInput(event.target.value)}
                  />
                  <div className="form-hint">
                    ค่าต้นฉบับ {baht(editingValues.originalNewPremium)} — บันทึกแยกไว้
                  </div>
                </label>
                <label>
                  <span className="form-label">แก้ไขทุนประกัน</span>
                  <input
                    className="form-control"
                    inputMode="decimal"
                    min="0"
                    type="number"
                    value={quoteSumInput}
                    onChange={(event) => setQuoteSumInput(event.target.value)}
                  />
                  <div className="form-hint">
                    ค่าต้นฉบับ {baht(editingValues.originalNewSumInsured)} — บันทึกแยกไว้
                  </div>
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" type="button" onClick={closeReview}>
                ยกเลิก
              </button>
              <button
                className="btn btn-danger"
                type="button"
                onClick={() => void complete(editingRecord, "REJECT")}
                disabled={workingKey === `${editingRecord.actionKey}:REJECT`}
              >
                {workingKey === `${editingRecord.actionKey}:REJECT` ? "กำลังปฏิเสธ..." : "ปฏิเสธ"}
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => void complete(editingRecord, "APPROVE")}
                disabled={workingKey === `${editingRecord.actionKey}:APPROVE`}
              >
                {workingKey === `${editingRecord.actionKey}:APPROVE` ? "กำลังอนุมัติ..." : "อนุมัติ Manual"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
