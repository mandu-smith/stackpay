import { Cl } from "@stacks/transactions";
import { describe, expect, it } from "vitest";
import { Buffer } from "buffer";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const merchant = accounts.get("wallet_1")!;
const recipient = accounts.get("wallet_2")!;
const payer = accounts.get("wallet_3")!;
const invalidPrincipal = "SP000000000000000000002Q6VF78"; // Burn address

describe("StackPay Core Contract Architecture", () => {
  describe("Initial State & Merchant Registration", () => {
    it("should register a merchant successfully", () => {
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));
      const apiKeyHash = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));

      const { result } = simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [webhook, apiKeyHash],
        merchant
      );
      expect(result).toBeOk(Cl.principal(merchant));

      // Verify merchant data
      const { result: merchantData } = simnet.callReadOnlyFn(
        "architecture",
        "get-merchant",
        [Cl.principal(merchant)],
        deployer
      );
      expect(merchantData).toBeSome(Cl.tuple({
        "is-active": Cl.bool(true),
        "webhook-url": webhook,
        "api-key-hash": apiKeyHash,
        "fee-recipient": Cl.none(),
        "created-at": Cl.uint(simnet.blockHeight)
      }));
    });

    it("should reject invalid webhook", () => {
      const invalidWebhook = Cl.some(Cl.stringAscii("http://example.com"));
      const apiKeyHash = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));

      const { result } = simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [invalidWebhook, apiKeyHash],
        merchant
      );
      expect(result).toBeErr(Cl.uint(108)); // ERR_INVALID_WEBHOOK
    });

    it("should reject empty API key hash", () => {
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));
      const emptyApiKeyHash = Cl.buffer(Buffer.from(""));

      const { result } = simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [webhook, emptyApiKeyHash],
        merchant
      );
      expect(result).toBeErr(Cl.uint(107)); // ERR_INVALID_INPUT
    });
  });

  describe("Invoice Creation", () => {
    it("should create an invoice successfully", () => {
      // Register merchant first
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      const amount = Cl.uint(10000000); // 10 STX
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      expect(result).toBeOk(Cl.stringAscii(`INV_${simnet.blockHeight}`));

      // Verify invoice details
      const invoiceId = result.type === "ok" ? result.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecture",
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
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));
    });

    it("should reject invalid principal", () => {
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(invalidPrincipal), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(109)); // ERR_INVALID_PRINCIPAL
    });

    it("should reject invalid amount", () => {
      const amount = Cl.uint(0); // Invalid amount
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(105)); // ERR_INVALID_AMOUNT
    });

    it("should reject invalid webhook", () => {
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const invalidWebhook = Cl.some(Cl.stringAscii("http://example.com"));

      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      const { result } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, invalidWebhook],
        merchant
      );
      expect(result).toBeErr(Cl.uint(108)); // ERR_INVALID_WEBHOOK
    });
  });

  describe("Payment Processing", () => {
    it("should process payment successfully", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Process payment
      const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));
      const { result } = simnet.callPublicFn(
        "architecture",
        "process-payment",
        [invoiceId, Cl.principal(payer), amount, txId],
        payer
      );
      expect(result).toBeOk(Cl.stringAscii(`RCP_${simnet.blockHeight}`));

      // Verify invoice status
      const startHeight = simnet.blockHeight - 1;
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecture",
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
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));

      // Verify receipt
      const receiptId = Cl.stringAscii(`RCP_${simnet.blockHeight}`);
      const { result: receiptData } = simnet.callReadOnlyFn(
        "architecture",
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

    it("should reject payment for already paid invoice", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Process first payment
      const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));
      simnet.callPublicFn(
        "architecture",
        "process-payment",
        [invoiceId, Cl.principal(payer), amount, txId],
        payer
      );

      // Attempt second payment
      const { result } = simnet.callPublicFn(
        "architecture",
        "process-payment",
        [invoiceId, Cl.principal(payer), amount, txId],
        payer
      );
      expect(result).toBeErr(Cl.uint(103)); // ERR_INVOICE_ALREADY_PAID
    });

    it("should reject insufficient payment", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Process insufficient payment
      const insufficientAmount = Cl.uint(1000);
      const txId = Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"));
      const { result } = simnet.callPublicFn(
        "architecture",
        "process-payment",
        [invoiceId, Cl.principal(payer), insufficientAmount, txId],
        payer
      );
      expect(result).toBeErr(Cl.uint(104)); // ERR_INSUFFICIENT_PAYMENT
    });
  });

  describe("Invoice Expiration", () => {
    it("should expire an invoice successfully", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice with short expiration
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(1);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Advance block height
      simnet.mineEmptyBlock();

      // Expire invoice
      const { result } = simnet.callPublicFn(
        "architecture",
        "expire-invoice",
        [invoiceId],
        merchant
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify invoice status
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecture",
        "get-invoice",
        [invoiceId],
        deployer
      );
      expect(invoiceData).toBeSome(Cl.tuple({
        merchant: Cl.principal(merchant),
        recipient: Cl.principal(recipient),
        amount,
        currency,
        status: Cl.uint(2), // STATUS_EXPIRED
        "created-at": Cl.uint(simnet.blockHeight - 2), // fix, seem -1 overflow, blockheight?
        "expires-at": Cl.uint(simnet.blockHeight - 1),
        "paid-at": Cl.none(),
        description,
        metadata,
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));
    });

    it("should reject expiration of non-existent invoice", () => {
      const { result } = simnet.callPublicFn(
        "architecture",
        "expire-invoice",
        [Cl.stringAscii("INVALID_ID")],
        merchant
      );
      expect(result).toBeErr(Cl.uint(101)); // ERR_INVOICE_NOT_FOUND
    });
  });

  describe("Admin Functions", () => {
    it("should allow contract owner to set platform fee recipient", () => {
      const { result } = simnet.callPublicFn(
        "architecture",
        "set-platform-fee-recipient",
        [Cl.principal(recipient)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject unauthorized platform fee recipient change", () => {
      const { result } = simnet.callPublicFn(
        "architecture",
        "set-platform-fee-recipient",
        [Cl.principal(recipient)],
        merchant
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR_UNAUTHORIZED
    });

    it("should allow contract owner to pause contract", () => {
      const { result } = simnet.callPublicFn(
        "architecture",
        "set-paused",
        [Cl.bool(true)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify paused state prevents invoice creation
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      expect(invoiceResult).toBeErr(Cl.uint(100)); // ERR_UNAUTHORIZED

      // Unpause contract
      simnet.callPublicFn(
        "architecture",
        "set-paused",
        [Cl.bool(false)],
        deployer
      );
    });
  });

  describe("Read-Only Functions", () => {
    it("should retrieve invoice details", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Query invoice
      const { result: invoiceData } = simnet.callReadOnlyFn(
        "architecture",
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
        "payment-address": Cl.none(),
        "webhook-url": webhook
      }));
    });

    it("should check if invoice is payable", () => {
      // Register merchant
      simnet.callPublicFn(
        "architecture",
        "register-merchant",
        [Cl.some(Cl.stringAscii("https://example.com/webhook")),
        Cl.buffer(Buffer.from("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "hex"))],
        merchant
      );

      // Create invoice
      const amount = Cl.uint(10000000);
      const currency = Cl.stringAscii("STX");
      const expiresInBlocks = Cl.uint(100);
      const description = Cl.stringUtf8("Test invoice");
      const metadata = Cl.stringUtf8("Test metadata");
      const webhook = Cl.some(Cl.stringAscii("https://example.com/webhook"));

      const { result: invoiceResult } = simnet.callPublicFn(
        "architecture",
        "create-invoice",
        [Cl.principal(recipient), amount, currency, expiresInBlocks, description, metadata, webhook],
        merchant
      );
      const invoiceId = invoiceResult.type === "ok" ? invoiceResult.value : null;
      if (invoiceId === null) {
        throw new Error("Invoice creation failed, invoiceId is null");
      }
      // Check if invoice is payable
      const { result: isPayable } = simnet.callReadOnlyFn(
        "architecture",
        "is-invoice-payable",
        [invoiceId],
        deployer
      );
      expect(isPayable).toBeBool(true);

      // Advance block height to expire invoice
      simnet.mineEmptyBlocks(101);

      // Check if invoice is no longer payable
      const { result: isPayableAfterExpiration } = simnet.callReadOnlyFn(
        "architecture",
        "is-invoice-payable",
        [invoiceId],
        deployer
      );
      expect(isPayableAfterExpiration).toBeBool(false);
    });

    it("should return none for non-existent invoice", () => {
      const { result } = simnet.callReadOnlyFn(
        "architecture",
        "get-invoice",
        [Cl.stringAscii("INVALID_ID")],
        deployer
      );
      expect(result).toBeNone();
    });
  });
});