export type BusinessResult =
  | "issued"
  | "high-risk"
  | "manual-blacklist"
  | "blocked"
  | "quote"
  | "contact-staff"
  | "rejected";

export type AgentInfo = {
  id: string;
  name: string;
  branch: string;
  transferAllowed: boolean;
};

export type TransferCase = {
  requestNo: string;
  sampleKey: string;
  chassisNumber: string;
  registrationNumber: string;
  customerName: string;
  idCard: string;
  phone: string;
  policyNo: string;
  policyType: string;
  product: string;
  carModel: string;
  coverStart: string;
  coverEnd: string;
  currentAgentId: string;
  targetAgentId: string;
  warningPremium: number;
  warningSumInsured: number;
  newPremium: number;
  newSumInsured: number;
  blacklistLabel: string;
  noticeNo: string;
  receivedTime: string;
  slaLabel: string;
  result: BusinessResult;
  resultTitle: string;
  resultDetail: string;
  nextAction: string;
  reason: string;
};

export type SampleOption = {
  sampleKey: string;
  label: string;
  requestNo: string;
};

export const agents: Record<string, AgentInfo> = {
  "00000": {
    id: "00000",
    name: "Default old agent",
    branch: "Source agent",
    transferAllowed: true
  },
  "99999": {
    id: "99999",
    name: "ตัวแทนเดิม - ห้ามโอน",
    branch: "สำนักงานใหญ่",
    transferAllowed: false
  },
  "88888": {
    id: "88888",
    name: "ตัวแทนปลายทางตัวอย่าง",
    branch: "Demo target",
    transferAllowed: true
  },
  "12345": {
    id: "12345",
    name: "วิริยะ ตัวแทนหลัก",
    branch: "กรุงเทพมหานคร",
    transferAllowed: true
  },
  "12346": {
    id: "12346",
    name: "ธนกฤต ประกันภัย",
    branch: "ชลบุรี",
    transferAllowed: true
  },
  "01234": {
    id: "01234",
    name: "สุภาวดี เซอร์วิส",
    branch: "นนทบุรี",
    transferAllowed: true
  },
  "01235": {
    id: "01235",
    name: "เชียงใหม่ มอเตอร์",
    branch: "เชียงใหม่",
    transferAllowed: true
  }
};

export const transferCases: TransferCase[] = [
  {
    requestNo: "TRF-2569-0142",
    sampleKey: "ACT-NORMAL",
    chassisNumber: "ACT-NORMAL",
    registrationNumber: "2กก 1234 กทม.",
    customerName: "สมชาย ใจดี",
    idCard: "1-2345-67890-12-3",
    phone: "081-234-5678",
    policyNo: "POL-MTR-0142",
    policyType: "ต่ออายุ",
    product: "รถยนต์ 2+ Save",
    carModel: "Toyota Camry 2020",
    coverStart: "01 ม.ค. 2568",
    coverEnd: "31 ธ.ค. 2568",
    currentAgentId: "12345",
    targetAgentId: "88888",
    warningPremium: 14500,
    warningSumInsured: 520000,
    newPremium: 15200,
    newSumInsured: 520000,
    blacklistLabel: "ไม่พบประวัติเฝ้าระวัง",
    noticeNo: "",
    receivedTime: "วันนี้ 09:20",
    slaLabel: "ดำเนินการเสร็จ",
    result: "issued",
    resultTitle: "ออกกรมธรรม์สำเร็จ",
    resultDetail: "รายการผ่านเงื่อนไขโอนรหัสและตรวจสอบเบี้ยแล้ว",
    nextAction: "แจ้งผลให้ตัวแทนและลูกค้า",
    reason: "ผ่าน STP"
  },
  {
    requestNo: "TRF-2569-0143",
    sampleKey: "ACT-HIGH-RISK",
    chassisNumber: "ACT-HIGH-RISK",
    registrationNumber: "ขห 4456 ชลบุรี",
    customerName: "วิภาวดี รุ่งเรือง",
    idCard: "3-9988-77665-55-1",
    phone: "085-999-1122",
    policyNo: "POL-MTR-0143",
    policyType: "ต่ออายุ",
    product: "รถยนต์ ชั้น 1",
    carModel: "Honda Accord 2021",
    coverStart: "15 ก.พ. 2568",
    coverEnd: "14 ก.พ. 2569",
    currentAgentId: "01234",
    targetAgentId: "88888",
    warningPremium: 22800,
    warningSumInsured: 780000,
    newPremium: 23500,
    newSumInsured: 780000,
    blacklistLabel: "พบประวัติ High Risk",
    noticeNo: "NTC-0099823",
    receivedTime: "วันนี้ 10:05",
    slaLabel: "เหลือ 47 ชม.",
    result: "high-risk",
    resultTitle: "รอพิจารณาอนุโลม",
    resultDetail: "พบรายการเฝ้าระวัง ต้องให้ผู้รับประกันภัยพิจารณาก่อนดำเนินการต่อ",
    nextAction: "เปิดรายการรอพิจารณา",
    reason: "Blacklist: High Risk"
  },
  {
    requestNo: "TRF-2569-0144",
    sampleKey: "ACT-QUOTE-FAIL",
    chassisNumber: "ACT-QUOTE-FAIL",
    registrationNumber: "1ฮก 8890 กทม.",
    customerName: "ธนพล มหาชัย",
    idCard: "2-5544-33221-10-5",
    phone: "089-111-3344",
    policyNo: "POL-MTR-0144",
    policyType: "ต่ออายุ",
    product: "รถยนต์ ชั้น 1",
    carModel: "BMW 320i 2022",
    coverStart: "01 มี.ค. 2568",
    coverEnd: "28 ก.พ. 2569",
    currentAgentId: "12345",
    targetAgentId: "88888",
    warningPremium: 31000,
    warningSumInsured: 1200000,
    newPremium: 28500,
    newSumInsured: 1200000,
    blacklistLabel: "ไม่พบประวัติเฝ้าระวัง",
    noticeNo: "",
    receivedTime: "วันนี้ 10:45",
    slaLabel: "รอเสนอราคา",
    result: "quote",
    resultTitle: "ต้องเสนอราคาใหม่",
    resultDetail: "เบี้ยที่เสนอราคาต่ำกว่าเบี้ยใบเตือน ต้องเข้าสู่ขั้นตอนเสนอราคา",
    nextAction: "ส่งรายการให้ทีมเสนอราคา",
    reason: "เบี้ยเสนอราคาต่ำกว่าใบเตือน"
  },
  {
    requestNo: "TRF-2569-0145",
    sampleKey: "ACT-CONTACT-STAFF",
    chassisNumber: "ACT-CONTACT-STAFF",
    registrationNumber: "4กง 2031 ขอนแก่น",
    customerName: "อรุณี สดใส",
    idCard: "4-1234-56789-01-8",
    phone: "087-444-5566",
    policyNo: "POL-MTR-0145",
    policyType: "ต่ออายุ",
    product: "รถยนต์ 3+",
    carModel: "Isuzu D-Max 2019",
    coverStart: "10 เม.ย. 2568",
    coverEnd: "09 เม.ย. 2569",
    currentAgentId: "01235",
    targetAgentId: "88888",
    warningPremium: 9200,
    warningSumInsured: 300000,
    newPremium: 9800,
    newSumInsured: 320000,
    blacklistLabel: "ไม่พบประวัติเฝ้าระวัง",
    noticeNo: "NTC-0099901",
    receivedTime: "วันนี้ 11:10",
    slaLabel: "ติดต่อเจ้าหน้าที่",
    result: "contact-staff",
    resultTitle: "มีเลขรับแจ้งแล้ว",
    resultDetail: "ต้องติดต่อเจ้าหน้าที่ปรับประกันก่อนเปลี่ยนแปลงรายการ",
    nextAction: "ติดต่อเจ้าหน้าที่ปรับประกัน",
    reason: "พบเลขรับแจ้งเดิม"
  },
  {
    requestNo: "TRF-2569-0146",
    sampleKey: "ACT-NONTRANSFERABLE",
    chassisNumber: "ACT-NONTRANSFERABLE",
    registrationNumber: "5รต 7700 นนทบุรี",
    customerName: "กิตติพงษ์ แสงทอง",
    idCard: "1-0011-22334-45-6",
    phone: "082-777-8899",
    policyNo: "POL-MTR-0146",
    policyType: "ต่ออายุ",
    product: "รถยนต์ ชั้น 2+",
    carModel: "Toyota Fortuner 2020",
    coverStart: "20 พ.ค. 2568",
    coverEnd: "19 พ.ค. 2569",
    currentAgentId: "99999",
    targetAgentId: "88888",
    warningPremium: 8800,
    warningSumInsured: 250000,
    newPremium: 9100,
    newSumInsured: 250000,
    blacklistLabel: "ไม่พบประวัติเฝ้าระวัง",
    noticeNo: "",
    receivedTime: "วันนี้ 11:30",
    slaLabel: "ปิดรายการ",
    result: "blocked",
    resultTitle: "ไม่สามารถโอนรหัสได้",
    resultDetail: "รหัสตัวแทนเดิมอยู่ในกลุ่มห้ามโอน",
    nextAction: "แจ้งตัวแทนเลือกปลายทางใหม่",
    reason: "Nontransferable agent"
  },
  {
    requestNo: "TRF-2569-0147",
    sampleKey: "ACT-BLACKLISTED",
    chassisNumber: "ACT-BLACKLISTED",
    registrationNumber: "7พก 2211 กทม.",
    customerName: "นภาพร ทวีสุข",
    idCard: "5-6677-88990-12-3",
    phone: "090-222-4455",
    policyNo: "POL-MTR-0147",
    policyType: "ต่ออายุ",
    product: "รถยนต์ ชั้น 1",
    carModel: "Mazda CX-5 2023",
    coverStart: "01 มิ.ย. 2568",
    coverEnd: "31 พ.ค. 2569",
    currentAgentId: "01234",
    targetAgentId: "88888",
    warningPremium: 18500,
    warningSumInsured: 650000,
    newPremium: 17000,
    newSumInsured: 680000,
    blacklistLabel: "พบรายการห้ามดำเนินการ",
    noticeNo: "",
    receivedTime: "วันนี้ 12:05",
    slaLabel: "ปฏิเสธ",
    result: "rejected",
    resultTitle: "ปฏิเสธรายการ",
    resultDetail: "พบเงื่อนไขห้ามดำเนินการจากการตรวจสอบรายชื่อ",
    nextAction: "แจ้งปฏิเสธรายการ",
    reason: "Blacklist: Reject"
  },
  {
    requestNo: "TRF-2569-0148",
    sampleKey: "ACT-AMLO-DOWN",
    chassisNumber: "ACT-AMLO-DOWN",
    registrationNumber: "3ขต 5599 เชียงใหม่",
    customerName: "เดชา มงคลธนวัฒน์",
    idCard: "6-1122-33445-56-7",
    phone: "083-555-6677",
    policyNo: "POL-MTR-0148",
    policyType: "ต่ออายุ",
    product: "รถยนต์ ชั้น 1",
    carModel: "Nissan Rogue 2021",
    coverStart: "05 ก.ค. 2568",
    coverEnd: "04 ก.ค. 2569",
    currentAgentId: "12346",
    targetAgentId: "88888",
    warningPremium: 26000,
    warningSumInsured: 900000,
    newPremium: 27500,
    newSumInsured: 900000,
    blacklistLabel: "ระบบตรวจสอบภายนอกไม่พร้อมใช้งาน",
    noticeNo: "",
    receivedTime: "วันนี้ 13:15",
    slaLabel: "รอตรวจสอบมือ",
    result: "manual-blacklist",
    resultTitle: "รอตรวจสอบรายชื่อ",
    resultDetail: "ระบบตรวจสอบรายชื่อไม่พร้อมใช้งาน ต้องส่งตรวจสอบด้วยมือ",
    nextAction: "ส่งให้เจ้าหน้าที่ตรวจสอบรายชื่อ",
    reason: "AMLO service unavailable"
  }
];

const aliases: Record<string, string> = {
  "ACT-TOO-EARLY": "TRF-2569-0151",
  "ACT-CONSENT": "TRF-2569-0153",
  "ACT-VERSIONING": "TRF-2569-0154"
};

const extraCases: TransferCase[] = [
  cloneCase("ACT-TOO-EARLY", aliases["ACT-TOO-EARLY"], "ภาณุวัฒน์ ก่อนกำหนด", "blocked", "ยังไม่ถึงช่วงต่ออายุ", "รอถึงวันที่สามารถต่ออายุ"),
  cloneCase("ACT-CONSENT", aliases["ACT-CONSENT"], "จันทร์เพ็ญ แนบยินยอม", "issued", "แนบเอกสารยินยอมครบถ้วน", "ดำเนินการออกกรมธรรม์"),
  cloneCase("ACT-VERSIONING", aliases["ACT-VERSIONING"], "ปกรณ์ ปรับเวอร์ชัน", "issued", "ปรับเวอร์ชันก่อนโอนรหัส", "ดำเนินการออกกรมธรรม์")
];

export const allTransferCases = [...transferCases, ...extraCases, ...createDmnCases()];

export const sampleOptions: SampleOption[] = allTransferCases.map((item) => ({
  sampleKey: item.sampleKey,
  label: `${item.requestNo} - ${item.customerName} (${item.chassisNumber})`,
  requestNo: item.requestNo
}));

export function findCaseByRequestNo(requestNo: string) {
  return allTransferCases.find((item) => item.requestNo === requestNo);
}

export function findCaseBySampleKey(sampleKey: string) {
  return allTransferCases.find((item) => item.sampleKey === sampleKey) ?? allTransferCases[0];
}

export function findCaseByChassis(chassisNumber: string) {
  return (
    allTransferCases.find((item) => item.chassisNumber === chassisNumber) ??
    allTransferCases.find((item) => item.sampleKey === chassisNumber) ??
    allTransferCases[0]
  );
}

function normalizedSearchValue(value: string) {
  return value.trim().toLowerCase();
}

function provinceSearchValues(value: string) {
  const normalized = normalizedSearchValue(value);

  if (normalized === "กรุงเทพมหานคร") {
    return [normalized, "กทม", "กทม."];
  }

  return normalized ? [normalized] : [];
}

export function findMockPolicySearch(search: {
  chassisNumber: string;
  registrationNumber: string;
  province: string;
  customerName: string;
}) {
  const chassisNumber = normalizedSearchValue(search.chassisNumber);
  const registrationNumber = normalizedSearchValue(search.registrationNumber);
  const provinceValues = provinceSearchValues(search.province);
  const customerName = normalizedSearchValue(search.customerName);

  if (!chassisNumber && !registrationNumber) {
    return null;
  }

  return (
    allTransferCases.find((item) => {
      const itemChassis = normalizedSearchValue(item.chassisNumber);
      const itemSampleKey = normalizedSearchValue(item.sampleKey);
      const itemRegistration = normalizedSearchValue(item.registrationNumber);
      const itemCustomerName = normalizedSearchValue(item.customerName);
      const matchesChassis =
        chassisNumber && (itemChassis === chassisNumber || itemSampleKey === chassisNumber);
      const matchesRegistration =
        registrationNumber &&
        itemRegistration.includes(registrationNumber) &&
        (provinceValues.length === 0 ||
          provinceValues.some((province) => itemRegistration.includes(province)));
      const matchesCustomer = !customerName || itemCustomerName.includes(customerName);

      return Boolean((matchesChassis || matchesRegistration) && matchesCustomer);
    }) ?? null
  );
}

export function agentName(agentId: string) {
  if (agentId === "00000") {
    return "Default old agent";
  }

  if (agentId === "99999") {
    return "Forbidden old agent";
  }

  return agents[agentId]?.name ?? agentId;
}

export function agentBranch(agentId: string) {
  if (agentId === "00000") {
    return "Source agent";
  }

  if (agentId === "99999") {
    return "Nontransferable";
  }

  return agents[agentId]?.branch ?? "-";
}

export function baht(value: number | null | undefined) {
  if (value === null || value === undefined) {
    return "-";
  }

  return `฿${value.toLocaleString("th-TH")}`;
}

export function resultBadgeClass(result: BusinessResult) {
  if (result === "issued") {
    return "badge badge-green";
  }

  if (result === "high-risk" || result === "manual-blacklist" || result === "quote" || result === "contact-staff") {
    return "badge badge-orange";
  }

  return "badge badge-red";
}

export function storedCaseKey(requestNo: string) {
  return `viriyah-transfer-${requestNo}`;
}

export function storedProcessKey(requestNo: string) {
  return `viriyah-transfer-live-${requestNo}`;
}

export function buildCustomCase(requestNo: string, chassisNumber: string, registrationNumber: string, customerName: string, agentId: string): TransferCase {
  const base = findCaseByChassis(chassisNumber);

  return {
    ...base,
    requestNo,
    sampleKey: chassisNumber || "CUSTOM",
    chassisNumber: chassisNumber || base.chassisNumber,
    registrationNumber: registrationNumber || base.registrationNumber,
    customerName: customerName || base.customerName,
    currentAgentId: agentId || base.currentAgentId,
    receivedTime: "เมื่อสักครู่"
  };
}

function cloneCase(
  sampleKey: string,
  requestNo: string,
  customerName: string,
  result: BusinessResult,
  resultTitle: string,
  nextAction: string
): TransferCase {
  const base = transferCases[0];

  return {
    ...base,
    requestNo,
    sampleKey,
    chassisNumber: sampleKey,
    registrationNumber: `REG-${sampleKey}`,
    customerName,
    result,
    resultTitle,
    resultDetail: nextAction,
    nextAction,
    reason: resultTitle,
    receivedTime: "วันนี้ 14:00",
    slaLabel: result === "issued" ? "ดำเนินการเสร็จ" : "รอดำเนินการ"
  };
}

function createDmnCases() {
  const agentIds = [
    "12345",
    "12345",
    "12346",
    "12346",
    "01234",
    "01234",
    "01235",
    "01235",
    "77777",
    "77777",
    "77777",
    "77777",
    "77777"
  ];

  return Array.from({ length: 13 }, (_, index) => {
    const row = String(index + 1).padStart(2, "0");
    const businessCase = cloneCase(
      `ACT-DMN-${row}`,
      `TRF-2569-D${row}`,
      `ลูกค้าทดสอบกฎ ${row}`,
      index % 3 === 0 ? "quote" : "issued",
      `ผลทดสอบกฎตัวแทนแถว ${row}`,
      index % 3 === 0 ? "ส่งให้ทีมเสนอราคา" : "ดำเนินการออกกรมธรรม์"
    );

    return {
      ...businessCase,
      currentAgentId: agentIds[index],
      targetAgentId: "88888"
    };
  });
}

