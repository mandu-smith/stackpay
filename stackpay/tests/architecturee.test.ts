
import { Cl } from "@stacks/transactions";
import { describe, expect, it } from "vitest";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const merchant = accounts.get("wallet_1")!;
const recipient = accounts.get("wallet_2")!;
const payer = accounts.get("wallet_3")!;
const invalidPrincipal = "SP000000000000000000002Q6VF78"; // Burn address
const counter = Cl.uint(0);

describe("stackpay architecturee", () => {
  describe("merchant registration", () => {
    it("should register a merchant successfully", () => {
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));
      const { result } = simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [webhook],
        merchant,
      );
      expect(result).toBeOk(Cl.principal(merchant));

      // verify merchant data
      const { result: merchantData } = simnet.callReadOnlyFn(
        "architecturee",
        "get-merchant",
        [Cl.principal(merchant)],
        deployer,
      );
      expect(merchantData).toBeSome(
        Cl.tuple({
          "is-active": Cl.bool(true),
          "webhook-url": webhook,
          "fee-recipient": Cl.none(),
          "created-at": Cl.uint(simnet.blockHeight),
        }),
      );
    });

    // it("should not allow duplicate merchant registration", () => {
    //   const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));
    //   const { result } = simnet.callPublicFn(
    //     "architecturee",
    //     "register-merchant",
    //     [webhook],
    //     merchant,
    //   );
    //   expect(result).toBeErr(Cl.uint(109));
    // });

    it("should not allow invalid webhook URL", () => {
      const invalidWebhook = Cl.some(Cl.stringAscii("invalid-url"));
      const { result } = simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [invalidWebhook],
        accounts.get("wallet_4")!,
      );
      expect(result).toBeErr(Cl.uint(108));
    });
  });


  describe("invoice creation", () => {
    it("should create an invoice successfully", () => {
      const amount = Cl.uint(1000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test invoice");
      const email = Cl.stringUtf8("johndoe@gmail.com");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // register merchant first
      simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
        merchant,
      );

      const { result } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, email, webhook],
        merchant,
      );
      expect(result).toBeOk(Cl.stringAscii(`INV_${simnet.blockHeight}_${counter.value.toString()}`));

      // verify invoice details
      const invoiceId = result.type === "ok" ? result.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecturee",
        "get-invoice",
        [invoiceId],
        deployer
      );
      expect(invoiceData).toBeSome(Cl.tuple({
        merchant: Cl.principal(merchant),
        recipient: Cl.principal(recipient),
        amount,
        currency,
        status: Cl.uint(0), // STATUS_PENDING
        "created-at": Cl.uint(simnet.blockHeight),
        "expires-at": Cl.uint(simnet.blockHeight + 100),
        "paid-at": Cl.none(),
        description,
        metadata,
        email,
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));
    });

    it("should reject invalid principal", () => {
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test invoice");
      const email = Cl.stringUtf8("johndoe@gmail.com"); const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // Register merchant
      simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(invalidPrincipal), amount, currency, expiresInBlocks, description, metadata, email, webhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(109)); // ERR_INVALID_PRINCIPAL
    });

    it("should reject invalid amount", () => {
      const amount = Cl.uint(0); // Invalid amount
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test invoice");
      const email = Cl.stringUtf8("johndoe@gmail.com"); const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // Register merchant
      simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, email, webhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(105)); // ERR_INVALID_AMOUNT
    });

    it("should reject invalid currency", () => {
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("BTC"); // Unsupported currency
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test invoice");
      const email = Cl.stringUtf8("johndoe@gmail.com"); const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // Register merchant
      simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, email, webhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(107)); // ERR_INVALID_CURRENCY
    });
  });


  describe("Payment Processing", () => {
    it("should process payment successfully", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecturee",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook"))],
        merchant
      );

      // set processor
      simnet.callPublicFn(
        "architecturee",
        "set-processor",
        [Cl.principal(payer)],
        deployer
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test invoice");
      const email = Cl.stringUtf8("johndoe@gmail.com"); const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecturee",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, email, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Process payment
      const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));
      const { result } = simnet.callPublicFn(
        "architecturee",
        "process-payment",
        [invoiceId, Cl.principal(payer), amount, txId],
        payer
      );
      expect(result).toBeOk(Cl.stringAscii(`RCP_${simnet.blockHeight}_${counter.value.toString()}`));

      // Verify invoice status
      const startHeight = simnet.blockHeight - 1;
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecturee",
        "get-invoice",
        [invoiceId],
        deployer
      );
      expect(invoiceData).toBeSome(Cl.tuple({
        merchant: Cl.principal(merchant),
        recipient: Cl.principal(recipient),
        amount,
        currency,
        status: Cl.uint(1), // STATUS_PAID
        "created-at": Cl.uint(startHeight), // fix, seem -1 overflow, blockheight?
        "expires-at": Cl.uint(startHeight + 100), // and
        "paid-at": Cl.some(Cl.uint(startHeight + 1)), // here too
        description,
        metadata,
        email,
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));

      // Verify receipt
      const receiptId = Cl.stringAscii(`RCP_${simnet.blockHeight}_${counter.value.toString()}`);
      const { result: receiptData } = simnet.callReadOnlyFn(
        "architecturee",
        "get-receipt",
        [receiptId],
        deployer
      );
      expect(receiptData).toBeSome(Cl.tuple({
        "invoice-id": invoiceId,
        payer: Cl.principal(payer),
        "amount-paid": amount,
        "tx-id": txId,
        "block-height": Cl.uint(simnet.blockHeight),
        timestamp: Cl.uint(simnet.blockHeight)
      }));
    });

  });
});
// });
