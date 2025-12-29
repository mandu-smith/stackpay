
import { Cl } from "@stacks/transactions";
import { beforeEach, describe, expect, it } from "vitest";


const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const merchant = accounts.get("wallet_1")!;
const payer = accounts.get("wallet_2")!;
const fakeDeployer = "ST2A2DJN1S6CPYDR5T00RBNNQKV6XZDKQDFJTYW1V";
const counter = Cl.uint(0);

// dummy txid buffer
const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));

describe("StackPay Processor Contract", () => {
  beforeEach(() => {
    // Register a merchant + create invoice in architecture
    simnet.callPublicFn(
      "architecturee",
      "register-merchant",
      [Cl.some(Cl.stringAscii("https://merchant.com/webhook"))],
      merchant
    );
  });

  describe("STX Payments", () => {
    it("should process STX invoice successfully", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(1000), Cl.stringAscii("STX"), Cl.uint(50),
        Cl.stringUtf8("STX invoice"), Cl.stringUtf8("meta"), Cl.stringUtf8("johndoe@gmail.com"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}_${counter.value.toString()}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      // set processor
      simnet.callPublicFn(
        "architecturee",
        "set-processor",
        [Cl.principal(payer)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "processorrr",
        "process-stx-payment",
        [Cl.stringAscii(invId), Cl.uint(1000), txId],
        payer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject wrong amount", () => {
      const { result: invRes } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(merchant), Cl.uint(2000), Cl.stringAscii("STX"), Cl.uint(50),
        Cl.stringUtf8("Wrong amt"), Cl.stringUtf8("meta"), Cl.stringUtf8("johndoe@gmail.com"), Cl.none()],
        merchant
      );
      const invId = `INV_${simnet.blockHeight}_${counter.value.toString()}`
      expect(invRes).toBeOk(Cl.stringAscii(invId));

      // mock send funds before can process?

      const { result } = simnet.callPublicFn(
        "processorrr",
        "process-stx-payment",
        [Cl.stringAscii(invId), Cl.uint(1000), txId],
        payer
      );
      expect(result).toBeErr(Cl.uint(405)); // ERR_INVALID_AMOUNT
    });

    describe("sBTC Payments", () => {
      it("should reject wrong token contract", () => {
        // register merchant first
        simnet.callPublicFn(
          "architecturee",
          "register-merchant",
          [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
          merchant,
        );

        const { result: invRes } = simnet.callPublicFn(
          "architecturee",
          "create-invoice",
          [Cl.principal(merchant), Cl.uint(5000), Cl.stringAscii("sBTC"), Cl.uint(100),
          Cl.stringUtf8("bad token"), Cl.stringUtf8("meta"), Cl.stringUtf8("johndoe@gmail.com"), Cl.none()],
          merchant
        );
        const invId = `INV_${simnet.blockHeight}_${counter.value.toString()}`
        expect(invRes).toBeOk(Cl.stringAscii(invId));

        const { result } = simnet.callPublicFn(
          "processorrr",
          "process-sbtc-payment",
          [Cl.stringAscii(invId), Cl.uint(5000), txId,
          Cl.contractPrincipal(fakeDeployer, "psalmuel")],
          payer
        );
        expect(result).toBeErr(Cl.uint(401)); // ERR_INVALID_TOKEN
      });
    })
  });
});