"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { requestJson } from "../../api-client";
import {
  OnlineClaimRecord,
  channelLabel,
  claimStatus,
  claimStatusMeta,
  formatClaimDateTime,
  toOnlineClaimRecord
} from "../online-claim-api";

export default function OnlineClaimQueuePage() {
  const [records, setRecords] = useState<OnlineClaimRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError("");
    try {
      const body = await requestJson<Record<string, unknown>[]>(
        "/api/online-claims",
        { cache: "no-store", signal },
        "ไม่สามารถโหลดรายการเคลมได้"
      );
      setRecords(body.map(toOnlineClaimRecord));
    } catch (loadError) {
      if (signal?.aborted) {
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "ไม่สามารถโหลดรายการเคลมได้");
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <div className="content">
      <section className="poc-list-heading">
        <div>
          <h1>คิวเคลมแห้งออนไลน์ (เจ้าหน้าที่)</h1>
          <p className="page-subtitle">กระบวนงาน 3 · พิจารณาเคลม · STP · FNOL</p>
        </div>
        <div className="topbar-right">
          <button className="btn btn-ghost btn-sm refresh-button" type="button" onClick={() => void load()}>
            รีเฟรช
          </button>
        </div>
      </section>

      {error ? <div className="alert alert-danger">{error}</div> : null}

      <section className="card table-card">
        {isLoading ? (
          <div className="empty-state">
            <div className="empty-icon">LOAD</div>
            <p>กำลังโหลดรายการเคลม</p>
          </div>
        ) : records.length === 0 ? (
          <div className="empty-state">
            <p>ยังไม่มีรายการเคลม</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>เลขเคลม</th>
                  <th>ผู้ขับขี่</th>
                  <th>ประเภท</th>
                  <th>ช่องทาง</th>
                  <th>FNOL</th>
                  <th>สถานะ</th>
                  <th>งานที่รอ</th>
                  <th>เริ่มเมื่อ</th>
                  <th>รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => {
                  const meta = claimStatusMeta(claimStatus(record));
                  return (
                    <tr key={record.requestNo}>
                      <td>
                        <Link className="table-link" href={`/online-claims/${encodeURIComponent(record.requestNo)}`}>
                          {record.requestNo}
                        </Link>
                      </td>
                      <td>
                        <div className="transfer-customer-name">{record.driverName || "-"}</div>
                        <div className="transfer-chassis">{record.policyNo || "-"}</div>
                      </td>
                      <td>{record.claimTypeCode || "-"}</td>
                      <td>{channelLabel(record.channel)}</td>
                      <td>{record.fnolNo || "-"}</td>
                      <td>
                        <span className={`badge ${meta.badge}`}>{meta.label}</span>
                      </td>
                      <td>{record.currentTaskName || "-"}</td>
                      <td>{formatClaimDateTime(record.createdAt)}</td>
                      <td className="table-actions">
                        <Link className="btn btn-ghost btn-sm" href={`/online-claims/${encodeURIComponent(record.requestNo)}`}>
                          🔍 ดูรายละเอียด
                        </Link>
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
  );
}
