import { BusinessResult, TransferCase, allTransferCases, findCaseByRequestNo } from "./business-data";

export type BusinessStatusView = {
  result: BusinessResult;
  title: string;
  detail: string;
  nextAction: string;
};

export type BusinessTransferRecord = {
  actionKey: string;
  liveKey: string;
  requestNo: string;
  customerName: string;
  registrationNumber: string;
  chassisNumber: string;
  policyId: string;
  policyType: string;
  productGroup: string;
  sourceAgentCode: string;
  targetAgentCode: string;
  blacklistStatus: string;
  receiptNo: string;
  businessStatus: string;
  outcome: string;
  warningPremium: number | null;
  newPremium: number | null;
  originalNewPremium: number | null;
  warningSumInsured: number | null;
  newSumInsured: number | null;
  originalNewSumInsured: number | null;
  policyExpiryDate: string;
  renewalAllowedDate: string;
  createdAt: string;
  updatedAt: string;
  endedAt: string;
  autoApproveAt: string;
};

export function toBusinessTransferRecord(item: Record<string, unknown>): BusinessTransferRecord {
  return {
    actionKey: String(item["task" + "Id"] ?? ""),
    liveKey: String(item["process" + "InstanceId"] ?? ""),
    requestNo: String(item.requestNo ?? ""),
    customerName: String(item.customerName ?? ""),
    registrationNumber: String(item.registrationNumber ?? ""),
    chassisNumber: String(item.chassisNumber ?? ""),
    policyId: String(item.policyId ?? ""),
    policyType: String(item.policyType ?? ""),
    productGroup: String(item.productGroup ?? ""),
    sourceAgentCode: String(item.sourceAgentCode ?? ""),
    targetAgentCode: String(item.targetAgentCode ?? ""),
    blacklistStatus: String(item.blacklistStatus ?? ""),
    receiptNo: String(item.receiptNo ?? ""),
    businessStatus: String(item.businessStatus ?? ""),
    outcome: String(item.outcome ?? ""),
    warningPremium: numberOrNull(item.warningPremium),
    newPremium: numberOrNull(item.newPremium),
    originalNewPremium: numberOrNull(item.originalNewPremium),
    warningSumInsured: numberOrNull(item.warningSumInsured),
    newSumInsured: numberOrNull(item.newSumInsured),
    originalNewSumInsured: numberOrNull(item.originalNewSumInsured),
    policyExpiryDate: String(item.policyExpiryDate ?? ""),
    renewalAllowedDate: String(item.renewalAllowedDate ?? ""),
    createdAt: String(item.createdAt ?? item.created ?? ""),
    updatedAt: String(item.updatedAt ?? ""),
    endedAt: String(item.endedAt ?? ""),
    autoApproveAt: String(item.autoApproveAt ?? "")
  };
}

function numberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function statusView(
  status: string,
  fallback?: TransferCase,
  renewalAllowedDate?: string,
  isSameAgentRenewal = false
): BusinessStatusView {
  if (status === "BLOCKED_TOO_EARLY") {
    return {
      result: "blocked",
      title: isSameAgentRenewal ? "ยังไม่ถึงช่วงต่ออายุ" : "ยังไม่ครบกำหนดเงื่อนไขการโอนรหัสตัวแทน",
      detail: renewalAllowedDate
        ? `สามารถดำเนินการได้ตั้งแต่วันที่ ${formatThaiDate(renewalAllowedDate)}`
        : isSameAgentRenewal
          ? "กรมธรรม์ยังอยู่นอกช่วงเวลาที่สามารถต่ออายุได้"
          : "รายการยังไม่ถึงวันที่สามารถโอนรหัสตัวแทนได้",
      nextAction: isSameAgentRenewal ? "รอถึงวันที่สามารถต่ออายุ" : "รอถึงวันที่ครบกำหนดเงื่อนไขการโอนรหัสตัวแทน"
    };
  }

  switch (status) {
    case "SUBMITTED":
    case "HIGH_RISK_AUTO_APPROVED":
      // In-flight: the Camunda process is still running (eventually consistent). Never fall through
      // to the mock fallback here, or an unfinished record would render as "issued".
      return {
        result: "quote",
        title: "กำลังดำเนินการ",
        detail: "ระบบกำลังตรวจสอบและดำเนินการรายการโอนรหัสตัวแทน",
        nextAction: "รอผลการดำเนินการ"
      };
    case "WAIT_HIGH_RISK_APPROVAL":
      return {
        result: "high-risk",
        title: "รอพิจารณาอนุโลม",
        detail: "พบรายการเฝ้าระวัง ต้องให้ผู้รับประกันภัยพิจารณาก่อนดำเนินการต่อ",
        nextAction: "เปิดรายการรอพิจารณา"
      };
    case "WAIT_MANUAL_BLACKLIST":
      return {
        result: "manual-blacklist",
        title: "รอตรวจสอบรายชื่อ",
        detail: "ระบบตรวจสอบรายชื่อไม่พร้อมใช้งาน ต้องส่งตรวจสอบด้วยมือ",
        nextAction: "ส่งให้เจ้าหน้าที่ตรวจสอบรายชื่อ"
      };
    case "WAIT_MANUAL_QUOTE":
    case "WAIT_MANUAL_QUOTE_ESCALATED":
      return {
        result: "quote",
        title: "ต้องเสนอราคาใหม่",
        detail: "รายการต้องให้ทีมเสนอราคาพิจารณาก่อนดำเนินการต่อ",
        nextAction: "ส่งรายการให้ทีมเสนอราคา"
      };
    case "CONTACT_STAFF":
      return {
        result: "blocked",
        title: "ติดต่อเจ้าหน้าที่",
        detail: "มีเลขรับแจ้งโปรดติดต่อเจ้าหน้าที่",
        nextAction: "ติดต่อเจ้าหน้าที่ปรับประกัน"
      };
    case "ISSUED":
    case "ISSUE_POLICY_AND_NOTIFY":
      return {
        result: "issued",
        title: "ออกกรมธรรม์สำเร็จ",
        detail: "รายการผ่านเงื่อนไขโอนรหัสและตรวจสอบเบี้ยแล้ว",
        nextAction: "แจ้งผลให้ตัวแทนและลูกค้า"
      };
    case "REJECTED_BLACKLIST":
      return {
        result: "rejected",
        title: "ปฏิเสธรายการ",
        detail: "พบเงื่อนไขห้ามดำเนินการจากการตรวจสอบรายชื่อ",
        nextAction: "แจ้งปฏิเสธรายการ"
      };
    case "REJECTED_HIGH_RISK":
      return {
        result: "rejected",
        title: "ไม่อนุโลมรายการ High Risk",
        detail: "ผู้รับประกันภัยไม่อนุมัติให้ดำเนินการโอนรหัสรายการนี้",
        nextAction: "แจ้งผลการพิจารณา"
      };
    case "BLOCKED_NONTRANSFERABLE":
      return {
        result: "blocked",
        title: "ไม่สามารถโอนรหัสได้",
        detail: "รหัสตัวแทนเดิมอยู่ในกลุ่มห้ามโอน",
        nextAction: "ไม่สามารถโอนรหัสได้"
      };
    case "REJECTED_QUOTE":
      return {
        result: "rejected",
        title: "ปฏิเสธการเสนอราคา",
        detail: "รายการเสนอราคาไม่ผ่านการพิจารณา",
        nextAction: "แจ้งปฏิเสธรายการ"
      };
    default:
      return fallback
        ? {
            result: fallback.result,
            title: fallback.resultTitle,
            detail: fallback.resultDetail,
            nextAction: fallback.nextAction
          }
        : {
            result: "quote",
            title: "กำลังตรวจสอบรายการ",
            detail: "ระบบกำลังดำเนินการตรวจสอบเงื่อนไขของรายการนี้",
            nextAction: "รอผลการตรวจสอบ"
          };
  }
}

export function formatThaiDate(value: string) {
  if (!value) {
    return "-";
  }

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium"
  }).format(date);
}

export function fallbackCaseForRecord(record: Partial<BusinessTransferRecord>) {
  return (
    findCaseByRequestNo(String(record.requestNo ?? "")) ??
    allTransferCases.find((item) => item.chassisNumber === record.chassisNumber) ??
    allTransferCases.find((item) => item.registrationNumber === record.registrationNumber) ??
    allTransferCases[0]
  );
}

export function formatDateTime(value: string) {
  if (!value) {
    return "-";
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
