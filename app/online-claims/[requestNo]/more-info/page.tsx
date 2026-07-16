"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { requestJson } from "../../../api-client";
import { CLAIM_TYPES, OnlineClaimRecord, toOnlineClaimRecord } from "../../online-claim-api";
import styles from "./more-info.module.css";

// Customer "provide more info" form. Reached via the deep link on the officer detail page (which in
// production we'd send over LINE). Pre-fills what we already have, highlights what's missing, and on
// submit completes the ut_moreInfo task (POST .../tasks/{key}/complete) so validate-claim re-runs.

type FieldType = "text" | "datetime-local" | "select";
const REQUIRED_FIELDS: { key: keyof OnlineClaimRecord; label: string; type: FieldType }[] = [
  { key: "driverName", label: "ชื่อ-สกุลผู้ขับขี่", type: "text" },
  { key: "licenseNo", label: "เลขใบขับขี่", type: "text" },
  { key: "incidentAt", label: "วันเวลาที่เกิดเหตุ", type: "datetime-local" },
  { key: "policyNo", label: "เลขกรมธรรม์", type: "text" },
  { key: "claimTypeCode", label: "ประเภทความเสียหาย", type: "select" },
  { key: "productGroup", label: "กลุ่มผลิตภัณฑ์", type: "text" }
];

const C = {
  gold: "#f5b21d",
  green: "#1e8a5b",
  danger: "#c0392b",
  text: "#15213b",
  muted: "#8a93a8",
  border: "#e4e8f2"
};

export default function MoreInfoPage() {
  const params = useParams<{ requestNo: string }>();
  const requestNo = decodeURIComponent(params.requestNo);

  const [record, setRecord] = useState<OnlineClaimRecord | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await requestJson<Record<string, unknown>>(`/api/online-claims/${encodeURIComponent(requestNo)}`);
      const rec = toOnlineClaimRecord(raw);
      setRecord(rec);
      setValues(
        Object.fromEntries(
          REQUIRED_FIELDS.map((f) => {
            const raw = String(rec[f.key] ?? "");
            return [f.key, f.type === "datetime-local" ? raw.slice(0, 16) : raw];
          })
        )
      );
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [requestNo]);

  useEffect(() => {
    void load();
  }, [load]);

  // Which required fields were missing when the claim parked — highlighted for the customer.
  const missing = useMemo(
    () => new Set(REQUIRED_FIELDS.filter((f) => !String(record?.[f.key] ?? "").trim()).map((f) => f.key)),
    [record]
  );

  const waitingForInfo = record?.businessStatus === "WAITING_MORE_INFO" && Boolean(record?.currentTaskKey);
  const canSubmit = REQUIRED_FIELDS.every((f) => String(values[f.key] ?? "").trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record?.currentTaskKey) {
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      // incidentAt comes from a datetime-local input ("2026-07-13T10:30"); send a full ISO instant so
      // the backend can parse it into the claim's Instant column.
      const payload: Record<string, string> = { ...values };
      if (payload.incidentAt) {
        const when = new Date(payload.incidentAt);
        if (!Number.isNaN(when.getTime())) {
          payload.incidentAt = when.toISOString();
        }
      }
      await requestJson(
        `/api/online-claims/tasks/${record.currentTaskKey}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ variables: payload })
        },
        "ส่งข้อมูลไม่สำเร็จ กรุณาลองใหม่"
      );
      setDone(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "ส่งข้อมูลไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.stage}>
      <div className={styles.phone} aria-label="หน้าจอโทรศัพท์สำหรับกรอกข้อมูลเคลมเพิ่มเติม">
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
            <div className={styles.brandMark}>V</div>
            <div className={styles.brandCopy}>
              <strong>วิริยะประกันภัย</strong>
              <span>บริการเคลมออนไลน์</span>
            </div>
            <span className={styles.channelBadge}>LINE OA</span>
          </header>

          <main className={styles.content}>
            <div className={styles.eyebrow}>ข้อมูลเคลม · ขั้นตอนเพิ่มเติม</div>
            <h1 className={styles.title}>กรอกข้อมูลเพิ่มเติม</h1>
            <div className={styles.requestNumber}>
              <span>เลขรับแจ้ง</span>
              <b>{requestNo}</b>
            </div>

            {loading ? (
              <div className={styles.loadingState}>
                <span className={styles.spinner} />
                กำลังโหลดข้อมูลเคลม…
              </div>
            ) : notFound ? (
              <Notice tone="danger">ไม่พบเลขรับแจ้งนี้</Notice>
            ) : done ? (
              <div className={styles.successState}>
                <div className={styles.successIcon}>✓</div>
                <h2>ส่งข้อมูลเรียบร้อยแล้ว</h2>
                <p>ระบบได้รับข้อมูลเพิ่มเติมและกำลังตรวจสอบเพื่อดำเนินการเคลมต่อ</p>
                <div className={styles.successReference}>
                  <span>เลขรับแจ้ง</span>
                  <b>{requestNo}</b>
                </div>
                <small>ท่านสามารถปิดหน้านี้ได้</small>
              </div>
            ) : !waitingForInfo ? (
              <Notice tone="green">
                รายการนี้ไม่ได้รอข้อมูลเพิ่มเติมแล้ว (อาจถูกกรอกหรือดำเนินการไปแล้ว) — สถานะปัจจุบัน:{" "}
                <b>{record?.currentTaskName || record?.businessStatus || "-"}</b>
              </Notice>
            ) : (
              <form onSubmit={submit} className={styles.form}>
                <Notice tone="gold">โปรดกรอกข้อมูลที่ยังขาด (ไฮไลต์สีเหลือง) เพื่อดำเนินการเคลมต่อ</Notice>
                {REQUIRED_FIELDS.map((f) => {
                  const isMissing = missing.has(f.key);
                  return (
                    <label key={String(f.key)} className={styles.field}>
                      <span>
                        {f.label} {isMissing ? <em className={styles.required}>ต้องกรอก</em> : <em className={styles.complete}>✓ ครบแล้ว</em>}
                      </span>
                      {f.type === "select" ? (
                        <select
                          value={values[f.key] ?? ""}
                          onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                          style={fieldStyle(isMissing)}
                        >
                          <option value="">— เลือกประเภท —</option>
                          {CLAIM_TYPES.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.code} · {t.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={f.type}
                          value={values[f.key] ?? ""}
                          onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                          style={fieldStyle(isMissing)}
                        />
                      )}
                    </label>
                  );
                })}

                {error ? <Notice tone="danger">{error}</Notice> : null}

                <button type="submit" disabled={!canSubmit || submitting} className={styles.submitButton}>
                  {submitting ? "กำลังส่ง…" : "ส่งข้อมูลและดำเนินการต่อ"}
                  {!submitting ? <span aria-hidden="true">→</span> : null}
                </button>
                <div className={styles.secureNote}>
                  <span aria-hidden="true">●</span> ข้อมูลของคุณถูกส่งผ่านระบบที่ปลอดภัย
                </div>
              </form>
            )}
          </main>

          <div className={styles.homeIndicator} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function fieldStyle(missing: boolean) {
  return {
    padding: "10px 12px",
    borderRadius: "9px",
    border: `1px solid ${missing ? C.gold : C.border}`,
    background: missing ? "#fff8ec" : "#fff",
    fontSize: "14px",
    color: C.text,
    outline: "none"
  } as const;
}

function Notice({ tone, children }: { tone: "gold" | "green" | "danger"; children: React.ReactNode }) {
  const map = {
    gold: { bg: "#fff8ec", border: C.gold, color: "#8a5a12" },
    green: { bg: "#eef8f2", border: "#bfe3cd", color: C.green },
    danger: { bg: "#fdf2f1", border: "#f3d2cd", color: C.danger }
  }[tone];
  return (
    <div style={{ padding: "12px 14px", borderRadius: "10px", background: map.bg, border: `1px solid ${map.border}`, color: map.color, fontSize: "13.5px", lineHeight: 1.55 }}>
      {children}
    </div>
  );
}
