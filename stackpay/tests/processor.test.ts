import { Cl } from "@stacks/transactions";
import { describe, expect, it, beforeEach } from "vitest";
import { Buffer } from "buffer";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const merchant = accounts.get("wallet_1")!;
const payer = accounts.get("wallet_2")!;
const fakeDeployer = "ST2A2DJN1S6CPYDR5T00RBNNQKV6XZDKQDFJTYW1V";

// dummy txid buffer
const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));

describe("StackPay Processor Contract", () => {
  beforeEach(() => {
    // Register a merchant + create invoice in architecture
    simnet.callPublicFn(
      "architecture",
      "register-merchant",
      [Cl.some(Cl.stringAscii("https://merchant.com/webhook")),
      Cl.buffer(Buffer.from("deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef", "hex"))],
      merchant
    );
  });

  describe("STX Payments", () => {
    it("should process STX invoice successfully", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(1000), Cl.stringAscii("STX"), Cl.uint(50),
        Cl.stringUtf8("STX invoice"), Cl.stringUtf8("meta"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      const { result } = simnet.callPublicFn(
        "processor",
        "process-stx-payment",
        [Cl.stringAscii(invId), Cl.uint(1000), txId],
        payer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject wrong amount", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(2000), Cl.stringAscii("STX"), Cl.uint(50),
        Cl.stringUtf8("Wrong amt"), Cl.stringUtf8("meta"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      const { result } = simnet.callPublicFn(
        "processor",
        "process-stx-payment",
        [Cl.stringAscii(invId), Cl.uint(1000), txId],
        payer
      );
      expect(result).toBeErr(Cl.uint(405)); // ERR_INVALID_AMOUNT
    });
  });

  describe("sBTC Payments", () => {
    it("should process sBTC invoice successfully", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(5000), Cl.stringAscii("SBTC"), Cl.uint(100),
        Cl.stringUtf8("sBTC invoice"), Cl.stringUtf8("meta"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      // call with fake sip-010 token contract (sbtc-token)
      const { result } = simnet.callPublicFn(
        "processor",
        "process-sbtc-payment",
        [Cl.stringAscii(invId), Cl.uint(5000), txId,
        Cl.contractPrincipal("SM3VDXK3WZZSA84XXFKAFAF15NNZX32CTSG82JFQ4", "sbtc-token")],
        payer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject wrong token contract", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(5000), Cl.stringAscii("SBTC"), Cl.uint(100),
        Cl.stringUtf8("bad token"), Cl.stringUtf8("meta"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      const { result } = simnet.callPublicFn(
        "processor",
        "process-sbtc-payment",
        [Cl.stringAscii(invId), Cl.uint(5000), txId,
        Cl.contractPrincipal(fakeDeployer, "psalmuel")],
        payer
      );
      expect(result).toBeErr(Cl.uint(401)); // ERR_INVALID_TOKEN
    });
  });

  describe("Subscriptions", () => {
    it("should create a subscription successfully", () => {
      const { result: subRes } = simnet.callPublicFn(
        "processor",
        "create-subscription",
        [Cl.principal(payer), Cl.uint(300), Cl.stringAscii("STX"), Cl.uint(10), Cl.none()],
        merchant
      );
      const subId = `SUB_${simnet.blockHeight}`;
      expect(subRes).toBeOk(Cl.stringAscii(subId));
      expect(subId.startsWith("SUB_")).toBe(true);

      const { result: subData } = simnet.callReadOnlyFn(
        "processor",
        "get-subscription",
        [Cl.stringAscii(subId)],
        deployer
      );
      expect(subData).toBeSome(Cl.tuple({
        merchant: Cl.principal(merchant),
        subscriber: Cl.principal(payer),
        amount: Cl.uint(300),
        currency: Cl.stringAscii("STX"),
        "interval-blocks": Cl.uint(10),
        "next-payment-block": Cl.uint(10 + simnet.blockHeight),
        "is-active": Cl.bool(true),
        "payments-made": Cl.uint(0),
        "max-payments": Cl.none()
      }));
    });

    it("should reject subscription with invalid amount", () => {
      const { result } = simnet.callPublicFn(
        "processor",
        "create-subscription",
        [Cl.principal(payer), Cl.uint(0), Cl.stringAscii("STX"), Cl.uint(10), Cl.none()],
        merchant
      );
      expect(result).toBeErr(Cl.uint(405));
    });

    it("should process recurring payment successfully", () => {
      const { result: subRes } = simnet.callPublicFn(
        "processor",
        "create-subscription",
        [Cl.principal(payer), Cl.uint(300), Cl.stringAscii("STX"), Cl.uint(1), Cl.some(Cl.uint(2))],
        merchant
      );
      const subId = `SUB_${simnet.blockHeight}`;
      expect(subRes).toBeOk(Cl.stringAscii(subId));
      // expect(subId.startsWith("SUB_")).toBe(true);

      // mine a block so interval passes
      simnet.mineEmptyBlock();

      const { result } = simnet.callPublicFn(
        "processor",
        "process-recurring-payment",
        [Cl.stringAscii(subId),
        Cl.contractPrincipal("SM3VDXK3WZZSA84XXFKAFAF15NNZX32CTSG82JFQ4", "sbtc-token")], // dummy token arg
        payer // confirm this
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Read-onlys", () => {
    it("should confirm STX is supported", () => {
      const { result } = simnet.callReadOnlyFn(
        "processor",
        "is-token-supported",
        [Cl.stringAscii("STX")],
        deployer
      );
      expect(result).toBeBool(true);
    });

    it("should confirm unsupported token is false", () => {
      const { result } = simnet.callReadOnlyFn(
        "processor",
        "is-token-supported",
        [Cl.stringAscii("FAKE")],
        deployer
      );
      expect(result).toBeBool(false);
    });
  });
});
