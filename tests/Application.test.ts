import { describe, it, expect, beforeEach } from "vitest";
import { bufferCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_TEMPLATE_ID = 101;
const ERR_INVALID_DOCUMENT_HASH = 102;
const ERR_INVALID_DESCRIPTION = 103;
const ERR_INVALID_PERMIT_TYPE = 110;
const ERR_INVALID_LOCATION = 111;
const ERR_INVALID_DURATION = 112;
const ERR_INVALID_AMOUNT = 113;
const ERR_INVALID_CURRENCY = 114;
const ERR_INVALID_START_DATE = 115;
const ERR_INVALID_END_DATE = 116;
const ERR_INVALID_RENEWAL_FEE = 117;
const ERR_APPLICATION_ALREADY_EXISTS = 105;
const ERR_APPLICATION_NOT_FOUND = 106;
const ERR_MAX_APPLICATIONS_EXCEEDED = 119;
const ERR_INVALID_APPLICATION_FEE = 104;

interface Application {
  applicant: string;
  templateId: number;
  documentHash: Uint8Array;
  description: string;
  timestamp: number;
  status: number;
  permitType: string;
  location: string;
  duration: number;
  amount: number;
  currency: string;
  startDate: number;
  endDate: number;
  renewalFee: number;
}

interface ApplicationUpdate {
  updateDescription: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ApplicationContractMock {
  state: {
    nextApplicationId: number;
    maxApplications: number;
    applicationFee: number;
    authorityContract: string | null;
    applications: Map<number, Application>;
    applicationUpdates: Map<number, ApplicationUpdate>;
    applicationsByHash: Map<string, number>;
  } = {
    nextApplicationId: 0,
    maxApplications: 10000,
    applicationFee: 500,
    authorityContract: null,
    applications: new Map(),
    applicationUpdates: new Map(),
    applicationsByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextApplicationId: 0,
      maxApplications: 10000,
      applicationFee: 500,
      authorityContract: null,
      applications: new Map(),
      applicationUpdates: new Map(),
      applicationsByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setApplicationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.applicationFee = newFee;
    return { ok: true, value: true };
  }

  submitApplication(
    templateId: number,
    documentHash: Uint8Array,
    description: string,
    permitType: string,
    location: string,
    duration: number,
    amount: number,
    currency: string,
    startDate: number,
    endDate: number,
    renewalFee: number
  ): Result<number> {
    if (this.state.nextApplicationId >= this.state.maxApplications) return { ok: false, value: ERR_MAX_APPLICATIONS_EXCEEDED };
    if (templateId <= 0) return { ok: false, value: ERR_INVALID_TEMPLATE_ID };
    if (documentHash.length !== 32) return { ok: false, value: ERR_INVALID_DOCUMENT_HASH };
    if (!description || description.length > 500) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (!["building", "event", "environmental"].includes(permitType)) return { ok: false, value: ERR_INVALID_PERMIT_TYPE };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (duration <= 0) return { ok: false, value: ERR_INVALID_DURATION };
    if (amount < 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (startDate < this.blockHeight) return { ok: false, value: ERR_INVALID_START_DATE };
    if (endDate <= startDate) return { ok: false, value: ERR_INVALID_END_DATE };
    if (renewalFee < 0) return { ok: false, value: ERR_INVALID_RENEWAL_FEE };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const hashKey = Buffer.from(documentHash).toString('hex');
    if (this.state.applicationsByHash.has(hashKey)) return { ok: false, value: ERR_APPLICATION_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };

    this.stxTransfers.push({ amount: this.state.applicationFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextApplicationId;
    const application: Application = {
      applicant: this.caller,
      templateId,
      documentHash,
      description,
      timestamp: this.blockHeight,
      status: 0,
      permitType,
      location,
      duration,
      amount,
      currency,
      startDate,
      endDate,
      renewalFee,
    };
    this.state.applications.set(id, application);
    this.state.applicationsByHash.set(hashKey, id);
    this.state.nextApplicationId++;
    return { ok: true, value: id };
  }

  getApplication(id: number): Application | null {
    return this.state.applications.get(id) || null;
  }

  updateApplication(id: number, updateDescription: string): Result<boolean> {
    const app = this.state.applications.get(id);
    if (!app) return { ok: false, value: false };
    if (app.applicant !== this.caller) return { ok: false, value: false };
    if (!updateDescription || updateDescription.length > 500) return { ok: false, value: false };

    const updated: Application = {
      ...app,
      description: updateDescription,
      timestamp: this.blockHeight,
    };
    this.state.applications.set(id, updated);
    this.state.applicationUpdates.set(id, {
      updateDescription,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getApplicationCount(): Result<number> {
    return { ok: true, value: this.state.nextApplicationId };
  }

  checkApplicationExistence(hash: Uint8Array): Result<boolean> {
    const hashKey = Buffer.from(hash).toString('hex');
    return { ok: true, value: this.state.applicationsByHash.has(hashKey) };
  }
}

describe("ApplicationContract", () => {
  let contract: ApplicationContractMock;

  beforeEach(() => {
    contract = new ApplicationContractMock();
    contract.reset();
  });

  it("submits an application successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const app = contract.getApplication(0);
    expect(app?.templateId).toBe(1);
    expect(app?.description).toBe("Test Description");
    expect(app?.permitType).toBe("building");
    expect(app?.location).toBe("Test Location");
    expect(app?.duration).toBe(30);
    expect(app?.amount).toBe(100);
    expect(app?.currency).toBe("STX");
    expect(app?.startDate).toBe(10);
    expect(app?.endDate).toBe(40);
    expect(app?.renewalFee).toBe(50);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate document hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    const result = contract.submitApplication(
      2,
      docHash,
      "Another Description",
      "event",
      "Another Location",
      60,
      200,
      "USD",
      20,
      80,
      100
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_APPLICATION_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects submission without authority contract", () => {
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects invalid template id", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      0,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TEMPLATE_ID);
  });

  it("rejects invalid document hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(31).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DOCUMENT_HASH);
  });

  it("rejects invalid permit type", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "invalid",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PERMIT_TYPE);
  });

  it("updates an application successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash,
      "Old Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    const result = contract.updateApplication(0, "New Description");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const app = contract.getApplication(0);
    expect(app?.description).toBe("New Description");
    const update = contract.state.applicationUpdates.get(0);
    expect(update?.updateDescription).toBe("New Description");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent application", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateApplication(99, "New Description");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-applicant", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateApplication(0, "New Description");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets application fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setApplicationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.applicationFee).toBe(1000);
    const docHash = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects application fee change without authority contract", () => {
    const result = contract.setApplicationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct application count", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash1 = new Uint8Array(32).fill(1);
    const docHash2 = new Uint8Array(32).fill(2);
    contract.submitApplication(
      1,
      docHash1,
      "Desc1",
      "building",
      "Loc1",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    contract.submitApplication(
      2,
      docHash2,
      "Desc2",
      "event",
      "Loc2",
      60,
      200,
      "USD",
      20,
      80,
      100
    );
    const result = contract.getApplicationCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks application existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash,
      "Test Description",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    const result = contract.checkApplicationExistence(docHash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const fakeHash = new Uint8Array(32).fill(3);
    const result2 = contract.checkApplicationExistence(fakeHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects application submission with empty description", () => {
    contract.setAuthorityContract("ST2TEST");
    const docHash = new Uint8Array(32).fill(1);
    const result = contract.submitApplication(
      1,
      docHash,
      "",
      "building",
      "Test Location",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION);
  });

  it("rejects application submission with max applications exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxApplications = 1;
    const docHash1 = new Uint8Array(32).fill(1);
    contract.submitApplication(
      1,
      docHash1,
      "Desc1",
      "building",
      "Loc1",
      30,
      100,
      "STX",
      10,
      40,
      50
    );
    const docHash2 = new Uint8Array(32).fill(2);
    const result = contract.submitApplication(
      2,
      docHash2,
      "Desc2",
      "event",
      "Loc2",
      60,
      200,
      "USD",
      20,
      80,
      100
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_APPLICATIONS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});