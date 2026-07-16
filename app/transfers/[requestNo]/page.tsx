"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { requestJson } from "../../api-client";
import {
  TransferCase,
  agentBranch,
  agentName,
  baht,
  findCaseByRequestNo,
  resultBadgeClass,
  storedCaseKey,
  storedProcessKey
} from "../../business-data";
import {
  BusinessTransferRecord,
  formatThaiDate,
  statusView,
  toBusinessTransferRecord
} from "../../transfer-records";
import { refreshSidebarBadges } from "../../sidebar-badges";

function readStoredCase(requestNo: string) {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = sessionStorage.getItem(storedCaseKey(requestNo));

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as TransferCase;
  } catch {
    return null;
  }
}

function readStoredProcessId(requestNo: string) {
  if (typeof window === "undefined") {
    return "";
  }

  return sessionStorage.getItem(storedProcessKey(requestNo)) ?? "";
}

function resultPanelClass(result: TransferCase["result"]) {
  if (result === "issued") {
    return "bl-result-card clean";
  }

  return "bl-result-card warning";
}

function blacklistLabelFromStatus(status: string) {
  switch (status) {
    case "CLEAR":
      return "ไม่พบประวัติเฝ้าระวัง";
    case "HIGH_RISK":
      return "พบประวัติ High Risk";
    case "BLACKLISTED":
    case "HARD_REJECT":
      return "พบรายการห้ามดำเนินการ";
    case "AMLO_DOWN":
      return "ระบบตรวจสอบภายนอกไม่พร้อมใช้งาน";
    default:
      return "";
  }
}

const terminalBusinessStatuses = new Set([
  "ISSUED",
  "ISSUE_POLICY_AND_NOTIFY",
  "POLICY_ISSUED",
  "REJECTED_BLACKLIST",
  "REJECTED_HIGH_RISK",
  "REJECTED_QUOTE",
  "HIGH_RISK_REJECTED",
  "MANUAL_BLACKLIST_REJECTED",
  "MANUAL_QUOTE_REJECTED",
  "BLOCKED_NONTRANSFERABLE",
  "BLOCKED_TOO_EARLY",
  "CONTACT_STAFF"
]);

function isTerminalRecord(record: BusinessTransferRecord | null) {
  if (!record) {
    return false;
  }

  return (
    Boolean(record.endedAt) ||
    terminalBusinessStatuses.has(record.businessStatus) ||
    terminalBusinessStatuses.has(record.outcome)
  );
}

function isTerminalResult(result: TransferCase["result"]) {
  return result === "issued" || result === "rejected" || result === "blocked";
}

function TransferDetailLoading({ requestNo }: { requestNo: string }) {
  return (
    <>
        <div className="content">
          <TransferWizardStepper />

          <section className="card table-card loading-card">
            <div className="empty-state">
              <div className="empty-icon">LOAD</div>
              <p>กำลังโหลดรายละเอียดรายการ</p>
              <p className="form-hint">{requestNo}</p>
            </div>
          </section>
        </div>
    </>
  );
}

function TransferWizardStepper() {
  return (
    <div className="wizard-stepper transfer-detail-stepper" aria-label="ขั้นตอนการโอนรหัสตัวแทน">
      <div className="wizard-step done">
        <span>1</span>
        <strong>ค้นหากรมธรรม์</strong>
      </div>
      <div className="wizard-step done">
        <span>2</span>
        <strong>ข้อมูลกรมธรรม์</strong>
      </div>
      <div className="wizard-step active">
        <span>3</span>
        <strong>ติดตามสถานะ</strong>
      </div>
    </div>
  );
}

export default function TransferDetailPage() {
  const params = useParams<{ requestNo: string }>();
  const requestNo = decodeURIComponent(params.requestNo);
  const [storedCase, setStoredCase] = useState<TransferCase | null>(null);
  const [record, setRecord] = useState<BusinessTransferRecord | null>(null);
  const [isLoadingRecord, setIsLoadingRecord] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusUnavailable, setStatusUnavailable] = useState(false);

  useEffect(() => {
    setStoredCase(readStoredCase(requestNo));
  }, [requestNo]);

  // Camunda is eventually consistent: a freshly submitted record starts as SUBMITTED and reaches
  // its terminal (or parked WAIT_*) status a moment later. We don't poll — the user pulls the latest
  // status with the refresh button (or a page reload) when they want it.
  const loadRecord = useCallback(async (signal?: AbortSignal) => {
    setIsRefreshing(true);
    setStatusUnavailable(false);

    try {
      const body = await requestJson<Record<string, unknown>>(
        `/api/agent-code-transfers/${encodeURIComponent(requestNo)}`,
        { cache: "no-store", signal },
        "ไม่พบรายการโอนรหัสตัวแทน"
      );
      const nextRecord = toBusinessTransferRecord(body);
      setRecord(nextRecord);
      setStatusUnavailable(false);
      if (nextRecord.liveKey) {
        sessionStorage.setItem(storedProcessKey(requestNo), nextRecord.liveKey);
      }
      // Reflect the freshly-read status in the sidebar review badges too — a record that has just
      // moved into a WAIT_* review state should bump its badge without waiting for the next navigation.
      refreshSidebarBadges();
    } catch {
      if (signal?.aborted) {
        return;
      }
      setRecord(null);
      setStatusUnavailable(true);
    } finally {
      if (!signal?.aborted) {
        setIsRefreshing(false);
        setIsLoadingRecord(false);
      }
    }
  }, [requestNo]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingRecord(true);
    void loadRecord(controller.signal);
    return () => controller.abort();
  }, [loadRecord]);

  const transfer = useMemo(
    () => storedCase ?? findCaseByRequestNo(requestNo) ?? findCaseByRequestNo("TRF-2569-0142"),
    [requestNo, storedCase]
  );

  if (isLoadingRecord) {
    return <TransferDetailLoading requestNo={requestNo} />;
  }

  if (!transfer) {
    return null;
  }

  const warningPremium = record?.warningPremium ?? transfer.warningPremium;
  const newPremium = record?.newPremium ?? transfer.newPremium;
  const originalNewPremium = record?.originalNewPremium ?? newPremium;
  const warningSumInsured = record?.warningSumInsured ?? transfer.warningSumInsured;
  const newSumInsured = record?.newSumInsured ?? transfer.newSumInsured;
  const originalNewSumInsured = record?.originalNewSumInsured ?? newSumInsured;
  const premiumPass = newPremium > warningPremium;
  const sumPass = newSumInsured >= warningSumInsured;
  const quoteValueChanged =
    originalNewPremium !== newPremium || originalNewSumInsured !== newSumInsured;
  const recordStatus = record
    ? statusView(
        record.outcome || record.businessStatus,
        transfer,
        record.renewalAllowedDate,
        Boolean(record.sourceAgentCode && record.sourceAgentCode === record.targetAgentCode)
      )
    : null;
  const displayedResult = recordStatus?.result ?? transfer.result;
  const displayedTitle = recordStatus?.title ?? transfer.resultTitle;
  const displayedDetail = recordStatus?.detail ?? transfer.resultDetail;
  const displayedNextAction = recordStatus?.nextAction ?? transfer.nextAction;
  const shouldShowNextAction =
    Boolean(displayedNextAction) && !isTerminalRecord(record) && (record ? true : !isTerminalResult(displayedResult));
  const customerName = record?.customerName || transfer.customerName;
  const registrationNumber = record?.registrationNumber || transfer.registrationNumber;
  const chassisNumber = record?.chassisNumber || transfer.chassisNumber;
  const policyNo = record?.policyId || transfer.policyNo;
  const policyType = record?.policyType || transfer.policyType;
  const product = record?.productGroup || transfer.product;
  const currentAgentId = record?.sourceAgentCode || transfer.currentAgentId;
  const targetAgentId = record?.targetAgentCode || transfer.targetAgentId;
  const currentAgent = agentName(currentAgentId);
  const targetAgent = agentName(targetAgentId);
  const blacklistLabel = blacklistLabelFromStatus(record?.blacklistStatus ?? "") || transfer.blacklistLabel;
  const receiptNo = record?.receiptNo || transfer.noticeNo || "ไม่มี";
  const coveragePeriod = record?.policyExpiryDate
    ? `สิ้นสุดความคุ้มครอง ${formatThaiDate(record.policyExpiryDate)}`
    : `${transfer.coverStart} - ${transfer.coverEnd}`;

  return (
    <>
        <div className="content">
          <TransferWizardStepper />

          <section className="policy-strip">
            <div>
              <div className="pol-no">{requestNo}</div>
              <div className="pol-meta">
                {policyNo} · {product} · {policyType}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button
                className="btn btn-ghost btn-sm refresh-button"
                type="button"
                onClick={() => void loadRecord()}
                disabled={isRefreshing}
              >
                {isRefreshing ? "กำลังรีเฟรช…" : "รีเฟรชสถานะ"}
              </button>
              <span className={resultBadgeClass(displayedResult)}>{displayedTitle}</span>
            </div>
          </section>

          <section className="detail-layout">
            <div className="detail-main">
              <div className={resultPanelClass(displayedResult)}>
                <div className="bl-title">{displayedTitle}</div>
                <div className="bl-sub">{displayedDetail}</div>
              </div>

              {statusUnavailable ? (
                <div className="status-note">
                  ยังไม่สามารถอัปเดตสถานะล่าสุดได้ กำลังแสดงข้อมูลรายการจากตัวอย่าง
                </div>
              ) : null}

              <div className="card">
                <div className="card-body">
                  <div className="section-title">ข้อมูลลูกค้าและรถยนต์</div>
                  <div className="info-grid">
                    <div className="info-row">
                      <span className="info-label">ลูกค้า</span>
                      <span className="info-value">{customerName}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">เลขบัตร</span>
                      <span className="info-value">{transfer.idCard}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">โทรศัพท์</span>
                      <span className="info-value">{transfer.phone}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">ทะเบียน</span>
                      <span className="info-value hl">{registrationNumber}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">เลขตัวถัง</span>
                      <span className="info-value">{chassisNumber}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">รุ่นรถ</span>
                      <span className="info-value">{transfer.carModel}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-body">
                  <div className="section-title">เปรียบเทียบทุนและเบี้ย</div>
                  <div className="premium-grid">
                    <div className="premium-box">
                      <div className="box-label">เบี้ยประกันใบเตือน</div>
                      <div className="amount">{baht(warningPremium)}</div>
                      <div className="box-label">ต่อปี</div>
                    </div>
                    <div className="premium-box soft">
                      <div className="box-label">เบี้ยประกันที่เสนอ</div>
                      <div className="amount">{baht(newPremium)}</div>
                      <div className={`box-label ${premiumPass ? "pass" : "fail"}`}>{premiumPass ? "ผ่านเงื่อนไข" : "ต้องพิจารณา"}</div>
                    </div>
                    <div className="sum-box">
                      <div className="box-label">ทุนประกันใบเตือน</div>
                      <div className="amount">{baht(warningSumInsured)}</div>
                      <div className="box-label">บาท</div>
                    </div>
                    <div className="sum-box">
                      <div className="box-label">ทุนประกันที่เสนอ</div>
                      <div className="amount">{baht(newSumInsured)}</div>
                      <div className={`box-label ${sumPass ? "pass" : "fail"}`}>{sumPass ? "ผ่านเงื่อนไข" : "ต้องพิจารณา"}</div>
                    </div>
                  </div>
                  {quoteValueChanged ? (
                    <div className="quote-comparison">
                      <div className="quote-pair before">
                        <span>เบี้ยที่เสนอก่อนพิจารณา</span>
                        <strong>{baht(originalNewPremium)}</strong>
                      </div>
                      <div className="quote-pair after">
                        <span>เบี้ยที่อนุมัติหลังพิจารณา</span>
                        <strong>{baht(newPremium)}</strong>
                      </div>
                      <div className="quote-pair before">
                        <span>ทุนที่เสนอก่อนพิจารณา</span>
                        <strong>{baht(originalNewSumInsured)}</strong>
                      </div>
                      <div className="quote-pair after">
                        <span>ทุนที่อนุมัติหลังพิจารณา</span>
                        <strong>{baht(newSumInsured)}</strong>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <aside className="detail-side">
              <div className="card">
                <div className="card-body">
                  <div className="section-title">การโอนรหัสตัวแทน</div>
                  <div className="agent-transfer">
                    <div className="agent-result-box">
                      <div className="agent-avatar-sm">{currentAgentId.slice(-2)}</div>
                      <div>
                        <div className="kv-label">ตัวแทนเดิม</div>
                        <div className="kv-value">{currentAgent}</div>
                        <div className="form-hint">
                          {currentAgentId} · {agentBranch(currentAgentId)}
                        </div>
                      </div>
                    </div>
                    <div className="transfer-arrow">↓</div>
                    <div className="agent-result-box">
                      <div className="agent-avatar-sm">{targetAgentId.slice(-2)}</div>
                      <div>
                        <div className="kv-label">ตัวแทนใหม่</div>
                        <div className="kv-value">{targetAgent}</div>
                        <div className="form-hint">
                          {targetAgentId} · {agentBranch(targetAgentId)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-body">
                  <div className="section-title">ผลการตรวจสอบ</div>
                  <div className="info-row">
                    <span className="info-label">รายชื่อเฝ้าระวัง</span>
                    <span className="info-value">{blacklistLabel}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">เลขรับแจ้ง</span>
                    <span className="info-value">{receiptNo}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">ระยะคุ้มครอง</span>
                    <span className="info-value">
                      {coveragePeriod}
                    </span>
                  </div>
                  {displayedResult === "blocked" && record?.renewalAllowedDate ? (
                    <div className="info-row">
                      <span className="info-label">วันที่เริ่มทำรายการได้</span>
                      <span className="info-value">{formatThaiDate(record.renewalAllowedDate)}</span>
                    </div>
                  ) : null}
                  {shouldShowNextAction ? (
                    <div className="consent-note">
                      <strong>ขั้นตอนถัดไป</strong>
                      <span>{displayedNextAction}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </aside>
          </section>
        </div>
    </>
  );
}
