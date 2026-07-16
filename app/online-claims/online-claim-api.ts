export type OnlineClaimRecord = {
  requestNo: string;
  processInstanceKey: string;
  channel: string;
  driverName: string;
  licenseNo: string;
  incidentAt: string;
  policyNo: string;
  registrationNumber: string;
  claimTypeCode: string;
  productGroup: string;
  counterpartyType: string;
  businessStatus: string;
  currentTaskKey: string;
  currentTaskName: string;
  outcome: string;
  coverageStatus: string;
  route: string;
  compensationApprovalFlag: string;
  requiredDocuments: string;
  fnolNo: string;
  accidentNoticeNo: string;
  fnolStatus: string;
  createdAt: string;
  updatedAt: string;
  endedAt: string;
};

export type OnlineClaimScenario = {
  code: string;
  label: string;
  hint: string;
};

// Mirrors the six rows seeded into online_claim_scenario_lookup by Liquibase.
export const ONLINE_CLAIM_SCENARIOS: OnlineClaimScenario[] = [
  { code: "OC-B05-STP", label: "B05 กระจกแตก · STP", hint: "เข้าเงื่อนไข STP · ออกเอกสารอัตโนมัติจนจบ" },
  { code: "OC-GD09-STP", label: "GD09 Good Drive · STP", hint: "STP โดยไม่อนุมัติค่าสินไหม" },
  { code: "OC-B02-CENTER", label: "B02 ชนคู่ปิด · ส่งศูนย์", hint: "ไม่เข้า STP · ส่งเจ้าหน้าที่/ศูนย์" },
  { code: "OC-COVERAGE-EXPIRED", label: "สิ้นสุดความคุ้มครอง", hint: "จบที่ขั้นตรวจสอบความคุ้มครอง" },
  { code: "OC-COVERAGE-TRANSIENT", label: "Coverage timeout · Manual", hint: "ลองใหม่จนส่งเจ้าหน้าที่ตรวจสอบ" },
  { code: "OC-DUPLICATE", label: "เคลมซ้ำ · Manual", hint: "ส่งเจ้าหน้าที่ตรวจสอบเคลมซ้ำ" }
];

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

export function toOnlineClaimRecord(item: Record<string, unknown>): OnlineClaimRecord {
  return {
    requestNo: text(item.requestNo),
    processInstanceKey: text(item.processInstanceKey),
    channel: text(item.channel),
    driverName: text(item.driverName),
    licenseNo: text(item.licenseNo),
    incidentAt: text(item.incidentAt),
    policyNo: text(item.policyNo),
    registrationNumber: text(item.registrationNumber),
    claimTypeCode: text(item.claimTypeCode),
    productGroup: text(item.productGroup),
    counterpartyType: text(item.counterpartyType),
    businessStatus: text(item.businessStatus),
    currentTaskKey: text(item.currentTaskKey),
    currentTaskName: text(item.currentTaskName),
    outcome: text(item.outcome),
    coverageStatus: text(item.coverageStatus),
    route: text(item.route),
    compensationApprovalFlag: text(item.compensationApprovalFlag),
    requiredDocuments: text(item.requiredDocuments),
    fnolNo: text(item.fnolNo),
    accidentNoticeNo: text(item.accidentNoticeNo),
    fnolStatus: text(item.fnolStatus),
    createdAt: text(item.createdAt),
    updatedAt: text(item.updatedAt),
    endedAt: text(item.endedAt)
  };
}

export type StatusMeta = { label: string; badge: string };

// Maps backend business status -> Thai label + badge colour class from globals.css.
export function claimStatusMeta(status: string): StatusMeta {
  switch (status) {
    case "COMPLETED":
      return { label: "อนุมันติ (STP)", badge: "badge-green" };
    case "NON_STP":
      return { label: "ส่งศูนย์ (Non-STP)", badge: "badge-blue" };
    case "WAITING_CASE_REVIEW":
      return { label: "รอจัดช่องทางส่งเคลม", badge: "badge-gold" };
    case "ROUTED_ONSITE":
      return { label: "ส่งศูนย์ On-site", badge: "badge-blue" };
    case "ROUTED_VCALL":
      return { label: "V-Call Online", badge: "badge-blue" };
    case "COVERAGE_EXPIRED":
      return { label: "สิ้นสุดความคุ้มครอง", badge: "badge-red" };
    case "WAITING_MANUAL_COVERAGE":
      return { label: "รอตรวจสอบความคุ้มครอง", badge: "badge-gold" };
    case "COVERAGE_CHECK_RETRYING":
      return { label: "กำลังลองใหม่", badge: "badge-orange" };
    case "WAITING_DUPLICATE_REVIEW":
      return { label: "รอตรวจสอบเคลมซ้ำ", badge: "badge-gold" };
    case "WAITING_MORE_INFO":
      return { label: "รอข้อมูลเพิ่มเติม", badge: "badge-orange" };
    case "SUBMITTED":
      return { label: "รับเรื่องแล้ว", badge: "badge-blue" };
    case "PROCESSING":
      return { label: "กำลังดำเนินการ", badge: "badge-blue" };
    case "COVERAGE_ACTIVE":
      return { label: "ความคุ้มครองปกติ", badge: "badge-green" };
    case "FNOL_RECEIVED":
      return { label: "ได้รับ FNOL แล้ว", badge: "badge-blue" };
    case "DOCUMENTS_RECEIVED":
      return { label: "ออกเอกสารแล้ว", badge: "badge-blue" };
    default:
      return { label: status || "-", badge: "badge-blue" };
  }
}

export function claimStatus(record: OnlineClaimRecord) {
  return record.outcome || record.businessStatus;
}

// Display label for the DMN route output: "CENTER" reads as "Non-STP" in the UI.
export function routeLabel(route: string) {
  if (!route) {
    return "";
  }
  return route === "CENTER" ? "Non-STP" : route;
}

// Display label for the intake channel: LINE_OA -> "LINE OA", web/online -> "Web".
export function channelLabel(channel: string) {
  switch (channel) {
    case "LINE_OA":
      return "Line OA";
    case "ONLINE":
    case "WEB":
      return "Web";
    default:
      return channel || "-";
  }
}

export type ClaimType = { code: string; name: string; stp: boolean; note?: string };

// Claim-type matrix — mirrors OnlineClaimApproval.dmn (DMN order). Shared by the
// customer wizard (damage picker) and the officer detail STP table.
export const CLAIM_TYPES: ClaimType[] = [
  { code: "B02", name: "รอยขูดขีด", stp: false },
  { code: "B03", name: "ถูกเฉี่ยวชน ไม่มีคู่กรณี", stp: false },
  { code: "B04", name: "หินกระเด็นใส่", stp: false },
  { code: "B05", name: "กระจกแตก (รวมฟิล์ม กระจกหน้า/หลัง)", stp: true, note: "STP เฉพาะประเภท 1 เท่านั้น" },
  { code: "B07", name: "ภัยธรรมชาติ / น้ำท่วม", stp: false },
  { code: "GD09", name: "Good Drive", stp: true },
  { code: "อื่นๆ", name: "ความเสียหายอื่น ๆ", stp: false }
];

export function claimTypeInfo(code: string) {
  return CLAIM_TYPES.find((item) => item.code === code);
}

export function formatClaimDateTime(value: string) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
