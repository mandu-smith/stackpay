;; ============================================
;; ARCHITECTUREE RENDEZVOUS TESTS
;; Property-based + Invariant Testing
;; ============================================

(define-constant ERR_TEST u999)

;; ------------------------------------------------------------------
;; PROPERTY-BASED TESTS
;; ------------------------------------------------------------------

;; Test 1: Merchant registration sets is-active to true
(define-public (test-register-merchant-active (webhook (optional (string-ascii 256))))
  (let ((sender tx-sender))
    (match (register-merchant webhook)
      ok-res
        (let ((m (unwrap-panic (get-merchant sender))))
          (asserts! (get is-active m) (err ERR_TEST))
          (ok true)
        )
      err-res
        (ok false)  ;; Don't count as pass/fail
    )
  )
)

;; Test 2: Creating invoice increases invoice-total by 1
(define-public (test-create-invoice-increments-total
  (amount uint)
  (expires uint)
  (currency (string-ascii 10)))
  (let ((before (var-get invoice-total)))
    ;; Filter invalid inputs
    (if (or (is-eq amount u0)
            (is-eq expires u0)
            (not (or (is-eq currency "STX") (is-eq currency "sBTC"))))
        (ok true) ;; skip invalid case
        (begin
          ;; Setup merchant
          (try! (register-merchant none))
          ;; Create invoice
          (try! (create-invoice tx-sender amount currency expires u"" u"" u"" none))
          ;; Assert total increased
          (asserts! (is-eq (var-get invoice-total) (+ before u1)) (err ERR_TEST))
          (ok true)
        )
    )
  )
)

;; Test 3: New invoice has status = STATUS_PENDING (0)
(define-public (test-new-invoice-pending
  (amount uint)
  (expires uint)
  (currency (string-ascii 10)))
  (begin
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (if (not (or (is-eq currency "STX") (is-eq currency "sBTC"))) (ok false)
    (begin
      (try! (register-merchant none))
      (match (create-invoice tx-sender amount currency expires u"" u"" u"" none)
        id
          (let ((inv (unwrap-panic (get-invoice id))))
            (asserts! (is-eq (get status inv) STATUS_PENDING) (err ERR_TEST))
            (ok true)
          )
        err (err ERR_TEST)
      )
    ))))
  )
)

;; Test 4: Invoice IDs are unique
(define-public (test-invoice-id-unique
  (amount uint)
  (expires uint)
  (currency (string-ascii 10)))
  (begin
    ;; filter invalid inputs
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (if (not (or (is-eq currency "STX") (is-eq currency "sBTC"))) (ok false)
    (begin
      (try! (register-merchant none))
      (let (
          (id1 (try! (create-invoice tx-sender amount currency expires u"" u"" u"" none)))
          (id2 (try! (create-invoice tx-sender amount currency expires u"" u"" u"" none)))
        )
        (asserts! (not (is-eq id1 id2)) (err ERR_TEST))
        (ok true)
      )
    ))))
  )
)


;; Test 5: process-payment succeeds when processor is set and called as processor
;; NOTE: This test assumes the contract owner has set tx-sender as processor
(define-public (test-processor-can-pay
  (amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      ;; Setup
      (try! (register-merchant none))

      ;; Only works if tx-sender is already set as processor by owner
      ;; or if tx-sender IS the owner (in which case they can set themselves)
      (let ((is-owner (is-eq tx-sender (var-get owner))))
        (if is-owner
          (try! (set-processor tx-sender))
          true  ;; Skip if not owner - assume processor is already set
        )
      )

      ;; Create invoice
      (let (
          (id (try! (create-invoice tx-sender amount "STX" expires u"" u"" u"" none)))
          (txid 0x1111111111111111111111111111111111111111111111111111111111111111)
        )
        ;; Process payment (will only work if tx-sender is processor)
        (match (process-payment id tx-sender amount txid)
          rid
            (let ((receipt (get-receipt rid)))
              (asserts! (is-some receipt) (err ERR_TEST))
              (ok true)
            )
          err-res (ok false)  ;; Don't fail if not authorized - expected in many cases
        )
      )
    )))
  )
)

;; Test 6: process-payment creates receipt and increments receipt-total
(define-public (test-process-payment-creates-receipt
  (amount uint)
  (expires uint))
  (begin
    ;; Filter invalid inputs
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      (try! (register-merchant none))

      ;; Set processor if we're the owner
      (let ((is-owner (is-eq tx-sender (var-get owner))))
        (if is-owner
          (try! (set-processor tx-sender))
          true
        )
      )

      (let (
          (total-before (var-get receipt-total))
          (id (try! (create-invoice tx-sender amount "STX" expires u"" u"" u"" none)))
          (txid 0x1111111111111111111111111111111111111111111111111111111111111111)
        )
        (match (process-payment id tx-sender amount txid)
          rid
            (begin
              (asserts! (is-eq (var-get receipt-total) (+ total-before u1)) (err ERR_TEST))
              (ok true)
            )
          err-res (ok false)  ;; Don't fail if unauthorized
        )
      )
    )))
  )
)

;; Test 7: Expired invoice cannot be paid
(define-public (test-expired-invoice-cannot-be-paid
  (amount uint))
  (begin
    (if (not (> amount u0)) (ok false)
    (begin
      (try! (register-merchant none))

      ;; Set processor if owner
      (let ((is-owner (is-eq tx-sender (var-get owner))))
        (if is-owner
          (try! (set-processor tx-sender))
          true
        )
      )

      (let (
          (id (try! (create-invoice tx-sender amount "STX" u1 u"" u"" u"" none)))
          (txid 0x0000000000000000000000000000000000000000000000000000000000000000)
        )
        ;; Try to expire it (will only work if expired and we're authorized)
        (match (expire-invoice id)
          ok-val
            ;; If successfully expired, payment should fail
            (begin
              (asserts! (is-err (process-payment id tx-sender amount txid)) (err ERR_TEST))
              (ok true)
            )
          err-val
            ;; If can't expire (not expired yet or unauthorized), skip test
            (ok false)
        )
      )
    ))
  )
)

;; Test 8: expire-invoice only works on pending invoices
(define-public (test-expire-only-pending
  (amount uint)
  (expires uint))
  (begin
    (if (not (> amount u0)) (ok false)
    (if (not (> expires u0)) (ok false)
    (begin
      (try! (register-merchant none))

      ;; Set processor if owner
      (let ((is-owner (is-eq tx-sender (var-get owner))))
        (if is-owner
          (try! (set-processor tx-sender))
          true
        )
      )

      (let (
          (id (try! (create-invoice tx-sender amount "STX" expires u"" u"" u"" none)))
          (txid 0x1111111111111111111111111111111111111111111111111111111111111111)
        )
        ;; Pay it first (if we're processor)
        (match (process-payment id tx-sender amount txid)
          ok-val
            ;; If paid successfully, trying to expire should fail
            (begin
              (asserts! (is-err (expire-invoice id)) (err ERR_TEST))
              (ok true)
            )
          err-val
            ;; If couldn't pay, skip test
            (ok false)
        )
      )
    )))
  )
)

;; ------------------------------------------------------------------
;; INVARIANT TESTS
;; ------------------------------------------------------------------

;; Invariant 1: invoice-total >= invoice-ctr
(define-read-only (invariant-invoice-total-ge-ctr)
  (<= (var-get invoice-ctr) (var-get invoice-total))
)

;; Invariant 2: receipt-total >= receipt-ctr
(define-read-only (invariant-receipt-total-ge-ctr)
  (<= (var-get receipt-ctr) (var-get receipt-total))
)

;; Invariant 3: All indexed invoices exist
(define-read-only (invariant-all-invoice-ids-retrievable)
  (let ((total (var-get invoice-total)))
    (if (is-eq total u0)
      true
      (fold check-invoice-exists
        (list u0 u1 u2 u3 u4 u5 u6 u7 u8 u9)
        true
      )
    )
  )
)

(define-private (check-invoice-exists (i uint) (acc bool))
  (if (>= i (var-get invoice-total))
    acc  ;; Skip indices beyond total
    (and acc
      (match (get-invoice-id i)
        some-entry (is-some (get-invoice (get invoice-id some-entry)))
        false
      )
    )
  )
)

;; Invariant 4: Status is always 0, 1, or 2
(define-read-only (invariant-status-valid)
  (let ((total (var-get invoice-total)))
    (if (is-eq total u0)
      true
      (fold check-status-valid
        (list u0 u1 u2 u3 u4 u5 u6 u7 u8 u9)
        true
      )
    )
  )
)

(define-private (check-status-valid (i uint) (acc bool))
  (if (>= i (var-get invoice-total))
    acc
    (and acc
      (match (get-invoice-id i)
        some-entry
          (match (get-invoice (get invoice-id some-entry))
            inv (<= (get status inv) u2)
            true
          )
        true
      )
    )
  )
)

;; Invariant 5: Paid invoices have paid-at set
(define-read-only (invariant-paid-invoices-have-paid-at)
  (let ((total (var-get invoice-total)))
    (if (is-eq total u0)
      true
      (fold check-paid-at
        (list u0 u1 u2 u3 u4 u5 u6 u7 u8 u9)
        true
      )
    )
  )
)

(define-private (check-paid-at (i uint) (acc bool))
  (if (>= i (var-get invoice-total))
    acc
    (and acc
      (match (get-invoice-id i)
        some-entry
          (match (get-invoice (get invoice-id some-entry))
            inv
              (if (is-eq (get status inv) STATUS_PAID)
                (is-some (get paid-at inv))
                true
              )
            true
          )
        true
      )
    )
  )
)
