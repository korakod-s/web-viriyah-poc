"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, requestJson } from "./api-client";
import {
  BusinessResult,
  TransferCase,
  agentBranch,
  agentName,
  allTransferCases,
  baht,
  findMockPolicySearch,
  storedCaseKey,
  storedProcessKey
} from "./business-data";
import { formatThaiDate } from "./transfer-records";

type WizardState = "search" | "not-found" | "result";

type SearchForm = {
  chassisNumber: string;
  registrationNumber: string;
  province: string;
  customerName: string;
};

type PolicyLookupResult = TransferCase & {
  policyId: string;
  productGroup: string;
  sourceAgentCode: string;
  targetAgentCode: string;
  blacklistStatus: string;
  receiptNo: string;
  policyExpiryDate: string;
};

const initialSearchForm: SearchForm = {
  chassisNumber: "",
  registrationNumber: "",
  province: "กรุงเทพมหานคร",
  customerName: ""
};

const provinceOptions = [
  "กรุงเทพมหานคร",
  "ชลบุรี",
  "เชียงใหม่",
  "ขอนแก่น",
  "นนทบุรี"
];

const businessResults = new Set<BusinessResult>([
  "issued",
  "high-risk",
  "manual-blacklist",
  "blocked",
  "quote",
  "contact-staff",
  "rejected"
]);

function newRequestNo() {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TRF-2569-${timestamp}-${random}`;
}

function textValue(value: unknown, fallback = "") {
  if (value === null || value === undefined) {
    return fallback;
  }

  const normalized = String(value);
  return normalized || fallback;
}

function numberValue(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeResult(value: unknown, fallback: BusinessResult): BusinessResult {
  const result = String(value ?? fallback) as BusinessResult;
  return businessResults.has(result) ? result : fallback;
}

function normalizeLookupResult(
  raw: Record<string, unknown> | TransferCase,
  searchForm: SearchForm
): PolicyLookupResult {
  const item = raw as Partial<PolicyLookupResult> & Record<string, unknown>;
  const chassisNumber = textValue(item.chassisNumber);
  const fallback =
    allTransferCases.find((transferCase) => transferCase.chassisNumber === chassisNumber || transferCase.sampleKey === chassisNumber) ??
    allTransferCases[0];
  const registrationNumber = textValue(
    searchForm.registrationNumber,
    textValue(item.registrationNumber, fallback.registrationNumber)
  );
  const customerName = textValue(
    searchForm.customerName,
    textValue(item.customerName, fallback.customerName)
  );

  return {
    requestNo: textValue(item.requestNo),
    sampleKey: textValue(item.mockScenario, textValue(item.sampleKey, textValue(item.chassisNumber, fallback.sampleKey))),
    chassisNumber: textValue(item.chassisNumber, fallback.chassisNumber),
    registrationNumber,
    customerName,
    idCard: textValue(item.idCard, fallback.idCard),
    phone: textValue(item.phone, fallback.phone),
    policyId: textValue(item.policyId, textValue(item.policyNo, fallback.policyNo)),
    policyNo: textValue(item.policyNo, textValue(item.policyId, fallback.policyNo)),
    policyType: textValue(item.policyType, fallback.policyType),
    product: textValue(item.product, fallback.product),
    productGroup: textValue(item.productGroup, textValue(item.product, fallback.product)),
    carModel: textValue(item.carModel, fallback.carModel),
    coverStart: textValue(item.coverStart, fallback.coverStart),
    coverEnd: textValue(item.coverEnd, fallback.coverEnd),
    currentAgentId: textValue(item.currentAgentId, textValue(item.sourceAgentCode, fallback.currentAgentId)),
    sourceAgentCode: textValue(item.sourceAgentCode, textValue(item.currentAgentId, fallback.currentAgentId)),
    targetAgentId: textValue(item.targetAgentId, textValue(item.targetAgentCode, fallback.targetAgentId)),
    targetAgentCode: textValue(item.targetAgentCode, textValue(item.targetAgentId, fallback.targetAgentId)),
    warningPremium: numberValue(item.warningPremium, fallback.warningPremium),
    warningSumInsured: numberValue(item.warningSumInsured, fallback.warningSumInsured),
    newPremium: numberValue(item.newPremium, fallback.newPremium),
    newSumInsured: numberValue(item.newSumInsured, fallback.newSumInsured),
    blacklistLabel: textValue(item.blacklistLabel, fallback.blacklistLabel),
    blacklistStatus: textValue(item.blacklistStatus),
    receiptNo: textValue(item.receiptNo),
    noticeNo: textValue(item.noticeNo, fallback.noticeNo),
    receivedTime: textValue(item.receivedTime, fallback.receivedTime),
    slaLabel: textValue(item.slaLabel, fallback.slaLabel),
    result: normalizeResult(item.result, fallback.result),
    resultTitle: textValue(item.resultTitle, fallback.resultTitle),
    resultDetail: textValue(item.resultDetail, fallback.resultDetail),
    nextAction: textValue(item.nextAction, fallback.nextAction),
    reason: textValue(item.reason, fallback.reason),
    policyExpiryDate: textValue(item.policyExpiryDate)
  };
}

function coverageLabel(policy: PolicyLookupResult) {
  if (policy.policyExpiryDate) {
    return `สิ้นสุดความคุ้มครอง ${formatThaiDate(policy.policyExpiryDate)}`;
  }

  return `${policy.coverStart} - ${policy.coverEnd}`;
}

export default function AgentCodeTransferPage() {
  const router = useRouter();
  const [wizardState, setWizardState] = useState<WizardState>("search");
  const [form, setForm] = useState<SearchForm>(initialSearchForm);
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyLookupResult | null>(null);
  const [targetAgentCode, setTargetAgentCode] = useState("");
  const [consentFileName, setConsentFileName] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  // Set when the backend rolls a submission back (503 — engine unavailable); drives the retry button.
  const [retryable, setRetryable] = useState(false);
  const [lookupSource, setLookupSource] = useState<"api" | "mock" | "">("");
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField<K extends keyof SearchForm>(field: K, value: SearchForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setMessage("");
    if (wizardState === "not-found") {
      setWizardState("search");
    }
  }

  function showResult(policy: PolicyLookupResult, source: "api" | "mock") {
    setSelectedPolicy(policy);
    setTargetAgentCode(policy.targetAgentCode || policy.targetAgentId);
    setConsentFileName("");
    setNote("");
    setLookupSource(source);
    setWizardState("result");
    setMessage("");
  }

  function showNotFound() {
    setSelectedPolicy(null);
    setLookupSource("");
    setWizardState("not-found");
    setMessage("ไม่พบกรมธรรม์ในระบบ กรุณาตรวจสอบข้อมูลใหม่");
  }

  async function searchPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.chassisNumber.trim() && !form.registrationNumber.trim()) {
      setMessage("กรุณากรอกเลขตัวถัง หรือทะเบียนรถอย่างน้อย 1 รายการ");
      setWizardState("search");
      return;
    }

    setIsSearching(true);
    setMessage("");
    const localMatch = findMockPolicySearch(form);
    const lookupChassisNumber = form.chassisNumber.trim() || localMatch?.chassisNumber || "";

    if (!lookupChassisNumber) {
      showNotFound();
      setIsSearching(false);
      return;
    }

    const params = new URLSearchParams({
      chassisNumber: lookupChassisNumber
    });

    try {
      const policy = await requestJson<Record<string, unknown>>(
        `/api/agent-code-transfers/policy-search?${params.toString()}`,
        { cache: "no-store" },
        "ไม่สามารถค้นหากรมธรรม์ได้"
      );
      showResult(normalizeLookupResult(policy, form), "api");
    } catch (searchError) {
      if (searchError instanceof ApiError && searchError.status === 404) {
        showNotFound();
        return;
      }
      setSelectedPolicy(null);
      setLookupSource("");
      setWizardState("search");
      setMessage("ไม่สามารถค้นหากรมธรรม์ได้ กรุณาลองใหม่");
    } finally {
      setIsSearching(false);
    }
  }

  function clearSearch() {
    setForm(initialSearchForm);
    setWizardState("search");
    setSelectedPolicy(null);
    setTargetAgentCode("");
    setConsentFileName("");
    setNote("");
    setMessage("");
    setLookupSource("");
  }

  function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runTransfer();
  }

  async function runTransfer() {
    if (!selectedPolicy) {
      return;
    }

    const trimmedTargetAgentCode = targetAgentCode.trim();
    const trimmedSourceAgentCode = (selectedPolicy.sourceAgentCode || selectedPolicy.currentAgentId).trim();

    if (!trimmedTargetAgentCode) {
      setMessage("กรุณากรอกรหัสตัวแทนใหม่");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    setRetryable(false);

    const draftRequestNo = selectedPolicy.requestNo || newRequestNo();
    const draftTransferCase = {
      ...selectedPolicy,
      requestNo: draftRequestNo,
      currentAgentId: trimmedSourceAgentCode,
      sourceAgentCode: trimmedSourceAgentCode,
      targetAgentId: trimmedTargetAgentCode,
      targetAgentCode: trimmedTargetAgentCode
    };
    const consentFileAttached = Boolean(consentFileName);

    try {
      const started = await requestJson<Record<string, unknown>>(
        "/api/processes/agent-code-transfers",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            ...draftTransferCase,
            requestNo: selectedPolicy.requestNo || undefined,
            selectedPolicy: draftTransferCase,
            agentId: trimmedSourceAgentCode,
            sourceAgentCode: trimmedSourceAgentCode,
            targetAgentCode: trimmedTargetAgentCode,
            consentFileAttached
          })
        },
        "ไม่สามารถดำเนินการได้ กรุณาลองใหม่"
      );
      const requestNo = textValue(started.requestNo, textValue(started.businessKey, draftRequestNo));
      const liveId = textValue(started["process" + "InstanceId"]);
      const transferCase = {
        ...draftTransferCase,
        requestNo
      };

      sessionStorage.setItem(storedCaseKey(requestNo), JSON.stringify(transferCase));

      if (liveId) {
        sessionStorage.setItem(storedProcessKey(requestNo), liveId);
      }

      router.push(`/transfers/${encodeURIComponent(requestNo)}`);
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.status === 404) {
        showNotFound();
        return;
      }
      // 503 = the workflow engine was unavailable, so the backend rolled the record back. Nothing was
      // created — re-submitting is safe, so offer an explicit retry.
      if (submitError instanceof ApiError && submitError.status === 503) {
        setRetryable(true);
        setMessage("ระบบไม่พร้อมใช้งานชั่วคราว ยังไม่มีการสร้างรายการโอนรหัส กรุณากดลองใหม่อีกครั้ง");
      } else {
        setMessage("ไม่สามารถดำเนินการได้ กรุณาลองใหม่");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const sourceAgentCode = selectedPolicy?.sourceAgentCode || selectedPolicy?.currentAgentId || "";
  const sourceAgentDisplay = sourceAgentCode ? agentName(sourceAgentCode) : "-";
  const targetAgentDisplay = targetAgentCode.trim() ? agentName(targetAgentCode.trim()) : "-";

  return (
    <div className="content agent-transfer-wizard">
      <section className="search-hero wizard-hero">
        <div className="search-hero-icon">📄</div>
        <div>
          <h1>ค้นหากรมธรรม์ต่ออายุ</h1>
          <p>กรอกข้อมูลอย่างน้อย 1 รายการเพื่อค้นหากรมธรรม์ที่ต้องการโอนรหัส</p>
          <span className="search-tag">ขั้นตอน 2.1 · ตรวจสอบกรมธรรม์</span>
          <span className="search-tag">Policy API</span>
        </div>
      </section>

      {wizardState !== "result" ? (
        <section className="wizard-search-stage">
          <form className="card form-card wizard-search-card" onSubmit={searchPolicy}>
            <div className="card-header compact wizard-search-title">
              <div>
                <h2>ค้นหาด้วยข้อมูลรถยนต์</h2>
              </div>
            </div>

            <label className="form-group">
              <span className="form-label">เลขตัวถัง (Chassis Number)</span>
              <input
                className="form-control"
                value={form.chassisNumber}
                onChange={(event) => updateField("chassisNumber", event.target.value)}
                placeholder="เช่น MHYXX1234PX012345"
              />
              <span className="form-hint">17 หลัก · ตัวอักษร + ตัวเลข</span>
            </label>

            <div className="wizard-divider">
              <span>หรือ</span>
            </div>

            <div className="form-grid wizard-registration-grid">
              <label className="form-group">
                <span className="form-label">ทะเบียนรถยนต์</span>
                <input
                  className="form-control"
                  value={form.registrationNumber}
                  onChange={(event) => updateField("registrationNumber", event.target.value)}
                  placeholder="เช่น 2กก 1234"
                />
              </label>

              <label className="form-group">
                <span className="form-label">จังหวัด</span>
                <select
                  className="form-control"
                  value={form.province}
                  onChange={(event) => updateField("province", event.target.value)}
                >
                  {provinceOptions.map((province) => (
                    <option key={province} value={province}>
                      {province}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="form-group">
              <span className="form-label">ชื่อ-สกุลผู้เอาประกัน (ไม่บังคับ)</span>
              <input
                className="form-control"
                value={form.customerName}
                onChange={(event) => updateField("customerName", event.target.value)}
                placeholder="ชื่อ-สกุล เพื่อยืนยันตัวตน"
              />
            </label>

            <div className="action-bar wizard-search-actions">
              <button className="btn btn-primary btn-search" disabled={isSearching} type="submit">
                {isSearching ? "กำลังค้นหา..." : "ค้นหากรมธรรม์"}
              </button>
              <button className="btn btn-ghost btn-clear" type="button" onClick={clearSearch}>
                ล้าง
              </button>
            </div>

            {message ? (
              <div className={wizardState === "not-found" ? "wizard-inline-note not-found" : "alert alert-danger"}>
                {message}
              </div>
            ) : null}
          </form>
        </section>
      ) : null}

      {wizardState === "result" && selectedPolicy ? (
        <form className="wizard-result-page" onSubmit={submitTransfer}>
          <div className="wizard-stepper" aria-label="ขั้นตอนการโอนรหัสตัวแทน">
            <div className="wizard-step done">
              <span>✓</span>
              <strong>ค้นหากรมธรรม์</strong>
            </div>
            <div className="wizard-step active">
              <span>2</span>
              <strong>ข้อมูลกรมธรรม์</strong>
            </div>
            <div className="wizard-step">
              <span>3</span>
              <strong>ติดตามสถานะ</strong>
            </div>
          </div>

          <section className="policy-strip wizard-policy-strip">
            <div>
              <div className="pol-no">{selectedPolicy.requestNo}</div>
              <div className="pol-meta">
                {selectedPolicy.policyNo} · {selectedPolicy.productGroup} · {selectedPolicy.policyType}
              </div>
            </div>
            <div className="wizard-policy-meta">
              <span>{coverageLabel(selectedPolicy)}</span>
              <span>{selectedPolicy.receivedTime}</span>
            </div>
          </section>

          {lookupSource === "mock" ? (
            <div className="status-note">
              ใช้ข้อมูลตัวอย่างชั่วคราวเนื่องจาก Policy API ไม่พร้อมใช้งาน
            </div>
          ) : null}

          {message ? (
            <div className="alert alert-danger">
              {message}
              {retryable ? (
                <button
                  className="btn btn-gold"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void runTransfer()}
                  style={{ display: "block", marginTop: "10px" }}
                >
                  {isSubmitting ? "กำลังดำเนินการ..." : "ลองใหม่อีกครั้ง"}
                </button>
              ) : null}
            </div>
          ) : null}

          <section className="detail-layout wizard-detail-layout">
            <div className="detail-main">
              <div className="card">
                <div className="card-body">
                  <div className="section-title">ผู้เอาประกันภัย</div>
                  <div className="info-grid">
                    <div className="info-row">
                      <span className="info-label">ชื่อ-สกุล</span>
                      <span className="info-value">{selectedPolicy.customerName}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">เลขบัตรประชาชน</span>
                      <span className="info-value">{selectedPolicy.idCard}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">โทรศัพท์</span>
                      <span className="info-value">{selectedPolicy.phone}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">เลขกรมธรรม์</span>
                      <span className="info-value hl">{selectedPolicy.policyId}</span>
                    </div>
                  </div>

                  <div className="section-title wizard-subsection-title">ข้อมูลรถยนต์</div>
                  <div className="info-grid">
                    <div className="info-row">
                      <span className="info-label">ยี่ห้อ / รุ่น</span>
                      <span className="info-value">{selectedPolicy.carModel}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">ทะเบียนรถ</span>
                      <span className="info-value hl">{selectedPolicy.registrationNumber}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">เลขตัวถัง</span>
                      <span className="info-value">{selectedPolicy.chassisNumber}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">ผลิตภัณฑ์</span>
                      <span className="info-value">{selectedPolicy.product}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-body">
                  <div className="section-title">ความคุ้มครอง (ใบเตือน)</div>
                  <div className="premium-grid wizard-premium-grid">
                    <div className="premium-box">
                      <div className="box-label">เบี้ยประกัน (ใบเตือน)</div>
                      <div className="amount">{baht(selectedPolicy.warningPremium)}</div>
                      <div className="box-label">ต่อปี</div>
                    </div>
                    <div className="sum-box">
                      <div className="box-label">ทุนประกันภัย</div>
                      <div className="amount">{baht(selectedPolicy.warningSumInsured)}</div>
                      <div className="box-label">บาท</div>
                    </div>
                    <div className="premium-box soft">
                      <div className="box-label">เบี้ยประกันใหม่</div>
                      <div className="amount">{baht(selectedPolicy.newPremium)}</div>
                      <div className="box-label">ต่อปี</div>
                    </div>
                    <div className="sum-box">
                      <div className="box-label">ทุนประกันใหม่</div>
                      <div className="amount">{baht(selectedPolicy.newSumInsured)}</div>
                      <div className="box-label">บาท</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-body">
                  <div className="section-title">ข้อมูลตัวแทนเดิม</div>
                  <div className="agent-result-box">
                    <div className="agent-avatar-sm">{sourceAgentCode.slice(-2) || "--"}</div>
                    <div>
                      <div className="kv-label">ตัวแทนเดิม</div>
                      <div className="kv-value">{sourceAgentDisplay}</div>
                      <div className="form-hint">
                        {sourceAgentCode || "-"} · {sourceAgentCode ? agentBranch(sourceAgentCode) : "-"}
                      </div>
                    </div>
                  </div>
                  <div className="status-note">
                    {selectedPolicy.blacklistLabel || selectedPolicy.blacklistStatus || "Validation: ไม่ต้องเช็ค"}
                  </div>
                </div>
              </div>
            </div>

            <aside className="detail-side">
              <div className="card wizard-action-panel">
                <div className="wizard-action-header">
                  <h2>ระบุตัวแทนใหม่</h2>
                  <p>ขั้นตอน 2.2</p>
                </div>
                <div className="card-body">
                  <label className="form-group">
                    <span className="form-label">รหัสตัวแทนใหม่ *</span>
                    <input
                      className="form-control"
                      value={targetAgentCode}
                      onChange={(event) => {
                        setTargetAgentCode(event.target.value);
                        setMessage("");
                      }}
                      placeholder="เช่น 01234"
                    />
                    <span className="form-hint">
                      กด Enter หรือปุ่มค้นหา เพื่อตรวจสอบตัวแทน
                    </span>
                  </label>

                  <div className="agent-result-box wizard-target-agent">
                    <div className="agent-avatar-sm">{targetAgentCode.trim().slice(-2) || "--"}</div>
                    <div>
                      <div className="kv-label">ตัวแทนใหม่</div>
                      <div className="kv-value">{targetAgentDisplay}</div>
                      <div className="form-hint">
                        {targetAgentCode.trim() || "-"} ·{" "}
                        {targetAgentCode.trim() ? agentBranch(targetAgentCode.trim()) : "-"}
                      </div>
                    </div>
                  </div>

                  <label className="form-group">
                    <span className="form-label">ไฟล์ Consent โอนรหัสตัวแทน</span>
                    <div className="consent-note wizard-consent-note">
                      <strong>Consent โอนรหัส</strong>
                      <span>มีไฟล์ Consent สามารถดำเนินการได้ทันที</span>
                    </div>
                    <input
                      className="form-control wizard-file-input"
                      type="file"
                      onChange={(event) => setConsentFileName(event.target.files?.[0]?.name ?? "")}
                    />
                  </label>

                  <div className="wizard-upload-box">
                    <strong>{consentFileName || "คลิกเพื่อเลือกไฟล์ หรือวางที่นี่"}</strong>
                    <span>รองรับ PDF, JPG, PNG · ไม่เกิน 10 MB</span>
                  </div>

                  <label className="form-group">
                    <span className="form-label">หมายเหตุ</span>
                    <textarea
                      className="form-control wizard-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="ระบุเหตุผลการโอนรหัสตัวแทน (ถ้ามี)"
                    />
                  </label>

                  <div className="action-bar wizard-submit-actions">
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => setWizardState("search")}>
                      ← ย้อนกลับ
                    </button>
                    <div className="wizard-submit-action-group">
                      <button className="btn btn-danger btn-sm" type="button" onClick={clearSearch}>
                        ✕ ยกเลิก
                      </button>
                      <button className="btn btn-gold" disabled={isSubmitting} type="submit">
                        {isSubmitting ? "กำลังดำเนินการ..." : "ดำเนินการต่อ →"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </section>
        </form>
      ) : null}
    </div>
  );
}
