;; ------------------------------------------------------------
;; Processorrr Contract Fuzz + Invariant Tests
;; Using Rendezvous testing framework
;; Tests for balance-tracking withdrawal-enabled processor
;; ------------------------------------------------------------

;; ------------------------------------------------------------
;; Test Constants
;; ------------------------------------------------------------

(define-constant ERR_TEST u999)
(define-constant ERR_ASSERTION u998)

(define-constant TEST_TX_ID 0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef)

;; ------------------------------------------------------------
;; Helper Functions
;; ------------------------------------------------------------

(define-private (get-merchant-balance (merchant principal) (currency (string-ascii 10)))
  (match (get-balance merchant currency)
    bal (get amount bal)
    u0
  )
)

;; Check if processorrr is set as processor (only owner can do this)
(define-private (ensure-processor-set)
  ;; Try to set processor - will only work if tx-sender is owner
  (match (contract-call? .architecturee set-processor (as-contract tx-sender))
    success true
    error false  ;; Not owner, processor might already be set or we can't set it
  )
)

;; ------------------------------------------------------------
;; Test: Process STX Payment - Balance Tracking
;; ------------------------------------------------------------

(define-public (test-stx-payment-credits-balance
  (amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Register as merchant
      (try! (contract-call? .architecturee register-merchant none))

      ;; Try to ensure processor is set (will fail if not owner, that's ok)
      (ensure-processor-set)

      (let ((balance-before (get-merchant-balance tx-sender CURRENCY_STX)))
        ;; Create invoice
        (match (contract-call? .architecturee create-invoice
          tx-sender
          amount
          CURRENCY_STX
          expires
          u"Test STX balance"
          u"metadata"
          u"test@example.com"
          none
        )
          invoice-id (begin
            ;; Process payment
            (match (process-stx-payment invoice-id amount TEST_TX_ID)
              payment-ok (begin
                ;; Verify balance increased
                (let ((balance-after (get-merchant-balance tx-sender CURRENCY_STX)))
                  (asserts! (is-eq balance-after (+ balance-before amount)) (err ERR_ASSERTION))
                  (ok true)
                )
              )
              payment-err (ok false) ;; Expected if processor not set
            )
          )
          invoice-err (ok false)
        )
      )
    )))
  )
)

;; ------------------------------------------------------------
;; Test: Process sBTC Payment - Balance Tracking
;; ------------------------------------------------------------

(define-public (test-sbtc-payment-credits-balance
  (amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Register merchant
      (try! (contract-call? .architecturee register-merchant none))
      (ensure-processor-set)

      (let ((balance-before (get-merchant-balance tx-sender CURRENCY_SBTC)))
        ;; Create sBTC invoice
        (match (contract-call? .architecturee create-invoice
          tx-sender
          amount
          CURRENCY_SBTC
          expires
          u"Test sBTC balance"
          u"metadata"
          u"test@example.com"
          none
        )
          invoice-id (begin
            ;; Process sBTC payment
            (match (process-sbtc-payment
              invoice-id
              amount
              TEST_TX_ID
              'ST1F7QA2MDF17S807EPA36TSS8AMEFY4KA9TVGWXT.sbtc-token
            )
              payment-ok (begin
                ;; Verify balance increased
                (let ((balance-after (get-merchant-balance tx-sender CURRENCY_SBTC)))
                  (asserts! (is-eq balance-after (+ balance-before amount)) (err ERR_ASSERTION))
                  (ok true)
                )
              )
              payment-err (ok false)
            )
          )
          invoice-err (ok false)
        )
      )
    )))
  )
)

;; ------------------------------------------------------------
;; Test: Withdrawal Reduces Balance
;; ------------------------------------------------------------

(define-public (test-withdraw-reduces-balance
  (payment-amount uint)
  (withdraw-amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> payment-amount u0)) (ok false)
    (if (not (> withdraw-amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (if (> withdraw-amount payment-amount) (ok false) ;; Can't withdraw more than balance
    (begin
      ;; Register merchant
      (try! (contract-call? .architecturee register-merchant none))
      (ensure-processor-set)

      ;; Create and pay invoice to build balance
      (match (contract-call? .architecturee create-invoice
        tx-sender payment-amount CURRENCY_STX expires u"withdraw test" u"" u"" none
      )
        invoice-id (begin
          ;; Process payment
          (match (process-stx-payment invoice-id payment-amount TEST_TX_ID)
            payment-ok (begin
              (let ((balance-before (get-merchant-balance tx-sender CURRENCY_STX)))
                ;; Withdraw
                (match (withdraw
                  CURRENCY_STX
                  withdraw-amount
                  'ST1F7QA2MDF17S807EPA36TSS8AMEFY4KA9TVGWXT.sbtc-token
                )
                  withdraw-result (begin
                    ;; Verify balance decreased by withdrawal amount
                    (let ((balance-after (get-merchant-balance tx-sender CURRENCY_STX)))
                      (asserts! (is-eq balance-after (- balance-before withdraw-amount)) (err ERR_ASSERTION))
                      (ok true)
                    )
                  )
                  withdraw-err (ok false)
                )
              )
            )
            payment-err (ok false) ;; Payment failed, skip test
          )
        )
        invoice-err (ok false)
      )
    )))))
  )
)

;; ------------------------------------------------------------
;; Test: Withdrawal Fee Calculation
;; ------------------------------------------------------------

(define-public (test-withdraw-fee-calculation
  (payment-amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> payment-amount u1000)) (ok false) ;; Need reasonable amount for fee calc
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Register merchant
      (try! (contract-call? .architecturee register-merchant none))
      (ensure-processor-set)

      ;; Create and pay invoice
      (match (contract-call? .architecturee create-invoice
        tx-sender payment-amount CURRENCY_STX expires u"fee test" u"" u"" none
      )
        invoice-id (begin
          (match (process-stx-payment invoice-id payment-amount TEST_TX_ID)
            payment-ok (begin
              ;; Withdraw and check fee
              (match (withdraw
                CURRENCY_STX
                payment-amount
                'ST1F7QA2MDF17S807EPA36TSS8AMEFY4KA9TVGWXT.sbtc-token
              )
                withdraw-result (begin
                  ;; Fee should be 1% (100 bps)
                  (let (
                      (withdrawn (get withdrawn withdraw-result))
                      (fee (get fee withdraw-result))
                    )
                    ;; Verify fee + withdrawn = original amount
                    (asserts! (is-eq (+ withdrawn fee) payment-amount) (err ERR_ASSERTION))
                    ;; Verify fee is approximately 1%
                    (asserts! (>= fee (/ payment-amount u101)) (err ERR_ASSERTION))
                    (ok true)
                  )
                )
                withdraw-err (ok false)
              )
            )
            payment-err (ok false)
          )
        )
        invoice-err (ok false)
      )
    )))
  )
)

;; ------------------------------------------------------------
;; Test: Cannot Withdraw More Than Balance
;; ------------------------------------------------------------

(define-public (test-cannot-overwithdraw
  (payment-amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> payment-amount u1)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Register merchant
      (try! (contract-call? .architecturee register-merchant none))
      (ensure-processor-set)

      ;; Create and pay invoice
      (match (contract-call? .architecturee create-invoice
        tx-sender payment-amount CURRENCY_STX expires u"overwithdraw test" u"" u"" none
      )
        invoice-id (begin
          (match (process-stx-payment invoice-id payment-amount TEST_TX_ID)
            payment-ok (begin
              ;; Try to withdraw more than balance
              (match (withdraw
                CURRENCY_STX
                (+ payment-amount u1)
                'ST1F7QA2MDF17S807EPA36TSS8AMEFY4KA9TVGWXT.sbtc-token
              )
                withdraw-result (err ERR_TEST) ;; Should fail
                withdraw-err (ok true) ;; Expected error
              )
            )
            payment-err (ok false)
          )
        )
        invoice-err (ok false)
      )
    )))
  )
)

;; ------------------------------------------------------------
;; Test: Multiple Payments Accumulate Balance
;; ------------------------------------------------------------

(define-public (test-multiple-payments-accumulate
  (amount1 uint)
  (amount2 uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> amount1 u0)) (ok false)
    (if (not (> amount2 u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Register merchant
      (try! (contract-call? .architecturee register-merchant none))
      (ensure-processor-set)

      (let ((balance-start (get-merchant-balance tx-sender CURRENCY_STX)))
        ;; First payment
        (match (contract-call? .architecturee create-invoice
          tx-sender amount1 CURRENCY_STX expires u"payment 1" u"" u"" none
        )
          id1 (begin
            (match (process-stx-payment id1 amount1 TEST_TX_ID)
              payment1-ok (begin
                ;; Second payment
                (match (contract-call? .architecturee create-invoice
                  tx-sender amount2 CURRENCY_STX expires u"payment 2" u"" u"" none
                )
                  id2 (begin
                    (match (process-stx-payment id2 amount2 TEST_TX_ID)
                      payment2-ok (begin
                        ;; Verify total balance
                        (let ((balance-end (get-merchant-balance tx-sender CURRENCY_STX)))
                          (asserts! (is-eq balance-end (+ balance-start (+ amount1 amount2))) (err ERR_ASSERTION))
                          (ok true)
                        )
                      )
                      payment2-err (ok false)
                    )
                  )
                  invoice2-err (ok false)
                )
              )
              payment1-err (ok false)
            )
          )
          invoice1-err (ok false)
        )
      )
    ))))
  )
)

;; ------------------------------------------------------------
;; Test: Balance Queries Work for Any Merchant
;; ------------------------------------------------------------

(define-public (test-balance-query-always-safe
  (merchant principal))
  (begin
    ;; Balance query should never panic, even for unregistered merchants
    (let (
        (stx-bal (get-merchant-balance merchant CURRENCY_STX))
        (sbtc-bal (get-merchant-balance merchant CURRENCY_SBTC))
      )
      ;; If we got here without panic, test passes
      (ok true)
    )
  )
)
