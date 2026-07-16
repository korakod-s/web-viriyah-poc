"use client";

import { CSSProperties, useState } from "react";
import { ApiError, requestJson } from "../api-client";
import { CLAIM_TYPES, claimTypeInfo } from "./online-claim-api";
import styles from "./online-claims.module.css";

const C = {
  navy: "#16387f",
  green: "#1e8a5b",
  danger: "#c0392b",
  text: "#15213b",
  muted: "#8a93a8",
  label: "#48526b",
  border: "#e4e8f2",
  inputBorder: "#d4dbeb",
  soft: "#f8fafd"
};

const STEPS = [
  { title: "ข้อมูลกรมธรรม์ & ผู้ขับขี่", sub: "ขั้นตอน 3.1 — กรอกข้อมูลให้ครบถ้วน" },
  { title: "รายละเอียดเหตุการณ์", sub: "วันเวลาที่เกิดเหตุ และลักษณะความเสียหาย" },
  { title: "แนบรูปถ่าย & เอกสาร", sub: "รูปความเสียหาย และสำเนาทะเบียนรถ" },
  { title: "ตรวจทานก่อนส่ง", sub: "ตรวจสอบข้อมูลให้ถูกต้อง" }
];

type WizardForm = {
  policyNo: string;
  registrationNumber: string;
  driverName: string;
  licenseNo: string;
  incidentAt: string;
  claimTypeCode: string;
};

const emptyForm: WizardForm = {
  policyNo: "",
  registrationNumber: "",
  driverName: "",
  licenseNo: "",
  incidentAt: "",
  claimTypeCode: ""
};

const inputStyle: CSSProperties = {
  padding: "11px 12px",
  border: `1px solid ${C.inputBorder}`,
  borderRadius: "10px",
  fontFamily: "inherit",
  fontSize: "13.5px",
  background: "#fff",
  outline: "none",
  color: C.text,
  width: "100%",
  boxSizing: "border-box"
};

const labelStyle: CSSProperties = { fontSize: "12px", fontWeight: 600, color: C.label };

function localDateStr(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() - offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localTimeStr() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function chipStyle(active: boolean): CSSProperties {
  return {
    padding: "9px 15px",
    borderRadius: "999px",
    border: `1px solid ${active ? C.navy : C.border}`,
    background: active ? C.navy : "#fff",
    color: active ? "#fff" : C.label,
    fontSize: "13px",
    fontWeight: 600,
    fontFamily: "inherit",
    cursor: "pointer"
  };
}

export default function OnlineClaimsPage() {
  return (
    <div className={`content ${styles.page}`}>
      {/* <section className="poc-list-heading">
        <div>
          <h1>แจ้งเคลมออนไลน์ (POC)</h1>
          <p className="page-subtitle">กระบวนงาน 3 · Online Dry Claim · มุมมองลูกค้า · Web / LINE OA</p>
        </div>
      </section> */}

      <CustomerWizard />
    </div>
  );
}

// ---------------- Customer mobile wizard ----------------

function CustomerWizard() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(emptyForm);
  const [photos, setPhotos] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  // Set when the backend rolls a submission back (503 — engine unavailable); drives the retry button.
  const [retryable, setRetryable] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [showCustomDate, setShowCustomDate] = useState(false);

  function update<K extends keyof WizardForm>(key: K, value: WizardForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function reset() {
    setStep(0);
    setForm(emptyForm);
    setPhotos(0);
    setSubmitted(null);
    setError("");
    setShowCustomDate(false);
  }

  // Incident date/time is stored in form.incidentAt as "YYYY-MM-DDTHH:mm".
  const incidentDate = form.incidentAt ? form.incidentAt.slice(0, 10) : "";
  const incidentTime = form.incidentAt ? form.incidentAt.slice(11, 16) : "";
  const todayStr = localDateStr(0);
  const yesterdayStr = localDateStr(1);
  const isToday = !showCustomDate && incidentDate === todayStr;
  const isYesterday = !showCustomDate && incidentDate === yesterdayStr;
  const isCustomDate = showCustomDate || (Boolean(incidentDate) && incidentDate !== todayStr && incidentDate !== yesterdayStr);

  function combineIncident(date: string, time: string) {
    return date ? `${date}T${time || localTimeStr()}` : "";
  }
  function pickDate(date: string) {
    update("incidentAt", combineIncident(date, incidentTime));
  }
  function pickTime(time: string) {
    update("incidentAt", combineIncident(incidentDate || todayStr, time));
  }

  const canNext =
    step === 0
      ? Boolean(form.policyNo && form.registrationNumber && form.driverName && form.licenseNo)
      : step === 1
        ? Boolean(form.incidentAt && form.claimTypeCode)
        : step === 2
          ? photos >= 2
          : true;

  async function submit() {
    setIsSubmitting(true);
    setError("");
    setRetryable(false);

    const incidentAt = form.incidentAt ? new Date(form.incidentAt).toISOString() : new Date().toISOString();
    const payload = {
      channel: "LINE_OA",
      driverName: form.driverName,
      licenseNo: form.licenseNo,
      incidentAt,
      policyNo: form.policyNo,
      registrationNumber: form.registrationNumber,
      claimTypeCode: form.claimTypeCode,
      productGroup: "1",
      counterpartyType: "NONE",
      imageReference: `mobile://${photos}-photos`,
      registrationDocumentReference: "mobile://reg-doc"
    };

    try {
      const started = await requestJson<Record<string, unknown>>(
        "/api/online-claims",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        },
        "ส่งแจ้งเคลมไม่สำเร็จ กรุณาลองใหม่"
      );
      const requestNo = String(started.requestNo ?? "");
      setSubmitted(requestNo);
    } catch (submitError) {
      // 503 = the backend accepted the submit but the workflow engine was unavailable, so it rolled the
      // record back. Nothing was created — re-submitting is safe, so offer an explicit retry.
      if (submitError instanceof ApiError && submitError.status === 503) {
        setRetryable(true);
        setError("ระบบไม่พร้อมใช้งานชั่วคราว ยังไม่มีการสร้างรายการ กรุณากดลองใหม่อีกครั้ง");
      } else {
        setError(submitError instanceof Error ? submitError.message : "ส่งแจ้งเคลมไม่สำเร็จ");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <PhoneFrame step={submitted ? -1 : step} channel="LINE OA">
      {submitted ? (
        <SuccessScreen requestNo={submitted} onRestart={reset} />
      ) : (
        <>
          <div className={styles.stepHeading}>
            <div className={styles.stepKicker}>ขั้นตอน {step + 1} จาก 4</div>
            <div className={styles.stepTitle}>{STEPS[step]!.title}</div>
            <div className={styles.stepSubtitle}>{STEPS[step]!.sub}</div>
          </div>

          {step === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
              <Field label="เลขที่กรมธรรม์" value={form.policyNo} onChange={(v) => update("policyNo", v)} placeholder="POL-ACTIVE" />
              <Field label="ทะเบียนรถยนต์" value={form.registrationNumber} onChange={(v) => update("registrationNumber", v)} placeholder="3ขข 7788 กทม" />
              <Field label="ชื่อผู้ขับขี่" value={form.driverName} onChange={(v) => update("driverName", v)} placeholder="ชื่อ-สกุล" />
              <Field label="เลขที่ใบขับขี่" value={form.licenseNo} onChange={(v) => update("licenseNo", v)} placeholder="AB-1234567" />
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <div style={{ marginBottom: "16px" }}>
                <span style={{ ...labelStyle, display: "block", marginBottom: "8px" }}>เกิดเหตุเมื่อไหร่?</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
                  <button type="button" style={chipStyle(isToday)} onClick={() => { setShowCustomDate(false); pickDate(todayStr); }}>
                    วันนี้
                  </button>
                  <button type="button" style={chipStyle(isYesterday)} onClick={() => { setShowCustomDate(false); pickDate(yesterdayStr); }}>
                    เมื่อวาน
                  </button>
                  <button type="button" style={chipStyle(isCustomDate)} onClick={() => setShowCustomDate(true)}>
                    📅 เลือกวัน
                  </button>
                </div>
                {isCustomDate ? (
                  <input
                    className={styles.input}
                    type="date"
                    value={incidentDate}
                    max={todayStr}
                    onChange={(event) => pickDate(event.target.value)}
                    style={{ ...inputStyle, marginBottom: "10px" }}
                  />
                ) : null}
                <span style={{ ...labelStyle, display: "block", marginBottom: "5px" }}>เวลาที่เกิดเหตุ</span>
                <input
                  className={styles.input}
                  type="time"
                  value={incidentTime}
                  onChange={(event) => pickTime(event.target.value)}
                  style={inputStyle}
                />
              </div>
              <div style={{ ...labelStyle, marginBottom: "8px" }}>ลักษณะความเสียหาย</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                {CLAIM_TYPES.filter((claim) => claim.code !== "อื่นๆ").map((damage) => {
                  const selected = form.claimTypeCode === damage.code;
                  return (
                    <button
                      className={styles.choiceCard}
                      key={damage.code}
                      type="button"
                      onClick={() => update("claimTypeCode", damage.code)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "11px 13px",
                        borderRadius: "10px",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        textAlign: "left",
                        border: `1px solid ${selected ? C.navy : C.border}`,
                        background: selected ? "#eef4ff" : "#fff"
                      }}
                    >
                      <span
                        style={{
                          width: "18px",
                          height: "18px",
                          borderRadius: "50%",
                          border: `2px solid ${selected ? C.navy : "#c6d0e8"}`,
                          background: selected ? C.navy : "#fff",
                          flex: "none"
                        }}
                      />
                      <span style={{ flex: 1 }}>
                        <span style={{ fontSize: "12.5px", fontWeight: 700, color: C.text }}>{damage.code}</span>
                        <span style={{ fontSize: "12px", color: C.muted, marginLeft: "8px" }}>{damage.name}</span>
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          color: damage.stp ? C.green : "#8a93a8"
                        }}
                      >
                        {damage.stp ? "STP" : "Manual"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                {[0, 1, 2, 3].map((index) => {
                  const filled = photos > index;
                  return (
                    <button
                      className={styles.photoCard}
                      key={index}
                      type="button"
                      onClick={() => setPhotos((current) => Math.max(current, index + 1))}
                      style={{
                        aspectRatio: "1",
                        borderRadius: "12px",
                        border: `1px dashed ${filled ? C.navy : "#c6d0e8"}`,
                        background: filled ? "#eef4ff" : "#fafbfe",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px",
                        fontFamily: "inherit"
                      }}
                    >
                      <span style={{ fontSize: "22px" }}>{filled ? "🖼️" : "＋"}</span>
                      <span style={{ fontSize: "11px", color: filled ? C.navy : C.muted }}>
                        {filled ? `รูปที่ ${index + 1}` : "เพิ่มรูป"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: "11.5px", color: C.muted, marginTop: "12px", textAlign: "center" }}>
                แตะกรอบเพื่อจำลองการอัปโหลด ({photos}/4) · อย่างน้อย 2 รูป
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                background: "#fff",
                borderRadius: "12px",
                border: `1px solid ${C.border}`,
                overflow: "hidden"
              }}
            >
              {(
                [
                  ["กรมธรรม์", form.policyNo],
                  ["ทะเบียน", form.registrationNumber],
                  ["ผู้ขับขี่", form.driverName],
                  ["ใบขับขี่", form.licenseNo],
                  ["วันเวลา", form.incidentAt ? form.incidentAt.replace("T", " ") : "-"],
                  ["ความเสียหาย", `${form.claimTypeCode} · ${claimTypeInfo(form.claimTypeCode)?.name ?? ""}`],
                  ["รูปถ่าย", `${photos} รูป`]
                ] as const
              ).map((row, index) => (
                <div
                  key={row[0]}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "11px 14px",
                    borderTop: index ? `1px solid ${C.soft}` : "none",
                    fontSize: "12.5px"
                  }}
                >
                  <span style={{ color: C.muted }}>{row[0]}</span>
                  <span style={{ fontWeight: 600, textAlign: "right", color: C.text }}>{row[1]}</span>
                </div>
              ))}
            </div>
          ) : null}

          {error ? (
            <div style={{ marginTop: "14px", fontSize: "12.5px", color: C.danger, background: "#fbe9e7", borderRadius: "10px", padding: "10px 12px" }}>
              {error}
              {retryable ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void submit()}
                  style={{
                    display: "block",
                    marginTop: "10px",
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "none",
                    background: isSubmitting ? "#c6d0e8" : C.navy,
                    color: "#fff",
                    fontWeight: 700,
                    fontFamily: "inherit",
                    fontSize: "12.5px",
                    cursor: isSubmitting ? "not-allowed" : "pointer"
                  }}
                >
                  {isSubmitting ? "กำลังส่ง..." : "ลองใหม่อีกครั้ง"}
                </button>
              ) : null}
            </div>
          ) : null}

          <div className={styles.actions}>
            {step > 0 ? (
              <button
                className={styles.backButton}
                type="button"
                onClick={() => setStep(step - 1)}
                style={{
                  padding: "12px 16px",
                  borderRadius: "10px",
                  border: "1px solid #c6d0e8",
                  background: "#fff",
                  color: C.navy,
                  fontWeight: 600,
                  fontFamily: "inherit",
                  cursor: "pointer",
                  fontSize: "13px"
                }}
              >
                ย้อนกลับ
              </button>
            ) : null}
            <button
              className={styles.nextButton}
              type="button"
              disabled={!canNext || isSubmitting}
              onClick={() => (step === 3 ? void submit() : setStep(step + 1))}
              style={{
                flex: 1,
                padding: "12px 16px",
                borderRadius: "10px",
                border: "none",
                background: canNext && !isSubmitting ? C.navy : "#c6d0e8",
                color: "#fff",
                fontWeight: 700,
                fontFamily: "inherit",
                cursor: canNext && !isSubmitting ? "pointer" : "not-allowed",
                fontSize: "13.5px"
              }}
            >
              {step === 3 ? (isSubmitting ? "กำลังส่ง..." : "ส่งแจ้งเคลม") : "ถัดไป"}
            </button>
          </div>
        </>
      )}
    </PhoneFrame>
  );
}

function PhoneFrame({ children, step, channel }: { children: React.ReactNode; step: number; channel: string }) {
  return (
    <div className={styles.phoneStage}>
      <div className={styles.phone} aria-label="หน้าจอโทรศัพท์สำหรับแจ้งเคลมออนไลน์">
        <div className={styles.screen}>
          <div className={styles.statusBar} aria-hidden="true">
            <span>9:41</span>
            <span className={styles.dynamicIsland} />
            <span className={styles.statusIcons}>
              <i />
              <i />
              <i />
            </span>
          </div>

          <header className={styles.appHeader}>
            <div className={styles.headerRow}>
              <div className={styles.brandMark}>V</div>
              <div className={styles.brandCopy}>
                <strong>วิริยะประกันภัย</strong>
                <span>บริการเคลมออนไลน์</span>
              </div>
              <span className={styles.channelBadge}>{channel}</span>
            </div>
            {step >= 0 ? (
              <div className={styles.progress} aria-label={`ขั้นตอน ${step + 1} จาก 4`}>
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={index <= step ? styles.progressActive : undefined}
                  />
                ))}
              </div>
            ) : null}
          </header>

          <main className={styles.phoneContent}>{children}</main>
          <div className={styles.homeIndicator} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className={styles.field}>
      <span style={labelStyle}>{label}</span>
      <input className={styles.input} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} style={inputStyle} />
    </label>
  );
}

function SuccessScreen({
  requestNo,
  onRestart
}: {
  requestNo: string;
  onRestart: () => void;
}) {
  return (
    <div
      style={{
        minHeight: "486px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "34px 0 28px",
        textAlign: "center"
      }}
    >
      <div
        style={{
          width: "68px",
          height: "68px",
          margin: "0 auto",
          borderRadius: "50%",
          background: "#e8f7ef",
          color: "#061a3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "32px",
          lineHeight: 1
        }}
      >
        ✓
      </div>
      <div style={{ fontSize: "17px", fontWeight: 800, marginTop: "18px", color: C.text }}>
        รับแจ้งเคลมเรียบร้อย
      </div>
      <div style={{ maxWidth: "320px", fontSize: "12.5px", color: C.muted, marginTop: "9px", lineHeight: 1.55 }}>
        ระบบกำลังตรวจสอบความคุ้มครองและส่งข้อมูลเข้าสู่ระบบเคลม
      </div>

      <div
        style={{
          width: "100%",
          margin: "24px 0 20px",
          padding: "18px 16px",
          background: "#fff",
          borderRadius: "14px",
          border: `1px solid ${C.border}`,
          boxShadow: "0 1px 2px rgba(20,40,90,.03)"
        }}
      >
        <div style={{ fontSize: "11.5px", color: C.muted }}>เลขที่อ้างอิงการแจ้ง</div>
        <div style={{ fontSize: "20px", fontWeight: 800, color: C.navy, marginTop: "6px", wordBreak: "break-all" }}>
          {requestNo}
        </div>
      </div>

      <button
        type="button"
        onClick={onRestart}
        style={{
          padding: "12px 22px",
          borderRadius: "10px",
          border: "1px solid #c6d0e8",
          background: "#fff",
          color: C.navy,
          fontWeight: 700,
          fontFamily: "inherit",
          cursor: "pointer",
          fontSize: "13px"
        }}
      >
        แจ้งเคลมใหม่
      </button>
    </div>
  );
}
