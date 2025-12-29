;; title: StackPay Payment Processor (MVP)
;; supports STX + sBTC payments and optional subscriptions

(use-trait invoice-trait .architecture.invoice-trait)
(use-trait sip-010-trait 'ST1NXBK3K5YYMD6FD41MVNP3JS1GABZ8TRVX023PT.sip-010-trait-ft-standard.sip-010-trait)

;; constants
(define-constant ERR_UNAUTHORIZED (err u400))
(define-constant ERR_INVALID_TOKEN (err u401))
(define-constant ERR_PAYMENT_FAILED (err u402))
(define-constant ERR_INVALID_AMOUNT (err u405))
(define-constant ERR_INVALID_INPUT (err u407))
(define-constant ERR_INACTIVE_SUBSCRIPTION (err u410))
(define-constant ERR_TOO_EARLY (err u411))
(define-constant ERR_MAX_PAYMENTS_EXCEEDED (err u412))

(define-constant CURRENCY_STX "STX")
(define-constant CURRENCY_SBTC "SBTC")

;; data maps
(define-map supported-tokens
  { currency: (string-ascii 10) }
  {
    token-contract: (optional principal),
    is-active: bool,
  } ;; none for STX, some for sBTC
)

;; supported currencies
(map-set supported-tokens { currency: CURRENCY_STX } {
  token-contract: none,
  is-active: true,
})
(map-set supported-tokens { currency: CURRENCY_SBTC } {
  token-contract: (some 'SM3VDXK3WZZSA84XXFKAFAF15NNZX32CTSG82JFQ4.sbtc-token),
  is-active: true,
})

;; private functions
(define-private (validate-currency (c (string-ascii 10)))
  (or (is-eq c CURRENCY_STX) (is-eq c CURRENCY_SBTC))
)

(define-private (validate-principal (p principal))
  (and
    (not (is-eq p 'SP000000000000000000002Q6VF78)) ;; burn address
    (not (is-eq p 'ST000000000000000000002AMW42H)) ;; reserved address
    true
  )
)

;; -----------------------
;; Payments
;; -----------------------

(define-public (process-stx-payment
    (invoice-id (string-ascii 64))
    (amount uint)
    (tx-id (buff 32))
  )
  (let (
      (payer tx-sender)
      (inv (unwrap! (contract-call? .architecture get-invoice invoice-id)
        ERR_PAYMENT_FAILED
      ))
    )
    (let ((i inv))
      (asserts! (is-eq (get currency i) CURRENCY_STX) ERR_INVALID_INPUT)
      (asserts! (> amount u0) ERR_INVALID_AMOUNT)
      (asserts! (is-eq amount (get amount i)) ERR_INVALID_AMOUNT)
      (try! (stx-transfer? amount payer (get merchant i)))
      (try! (contract-call? .architecture process-payment invoice-id payer amount tx-id))
      (ok true)
    )
  )
)

(define-public (process-sbtc-payment
    (invoice-id (string-ascii 64))
    (amount uint)
    (tx-id (buff 32))
    (token <sip-010-trait>)
  )
  (let (
      (payer tx-sender)
      (inv (unwrap! (contract-call? .architecture get-invoice invoice-id)
        ERR_PAYMENT_FAILED
      ))
      (info (unwrap! (map-get? supported-tokens { currency: CURRENCY_SBTC })
        ERR_INVALID_TOKEN
      ))
    )
    (let ((i inv))
      (asserts! (is-eq (get currency i) CURRENCY_SBTC) ERR_INVALID_INPUT)
      (asserts! (> amount u0) ERR_INVALID_AMOUNT)
      (asserts! (is-eq amount (get amount i)) ERR_INVALID_AMOUNT)
      (let ((reg (unwrap! (get token-contract info) ERR_INVALID_TOKEN)))
        (asserts! (get is-active info) ERR_INVALID_TOKEN)
        (asserts! (is-eq reg (contract-of token)) ERR_INVALID_TOKEN)
        (try! (contract-call? token transfer amount payer (get merchant i) none))
        (try! (contract-call? .architecture process-payment invoice-id payer amount
          tx-id
        ))
        (ok true)
      )
    )
  )
)

;; -----------------------
;; Subscriptions (optional)
;; -----------------------

(define-data-var subscription-counter uint u0)

(define-map subscriptions
  { subscription-id: (string-ascii 64) }
  {
    merchant: principal,
    subscriber: principal,
    amount: uint,
    currency: (string-ascii 10),
    interval-blocks: uint,
    next-payment-block: uint,
    is-active: bool,
    payments-made: uint,
    max-payments: (optional uint),
  }
)

(define-private (new-sub-id)
  (let ((c (var-get subscription-counter)))
    (var-set subscription-counter (+ c u1))
    (concat "SUB_" (int-to-ascii (+ stacks-block-height c)))
  )
)

(define-public (create-subscription
    (subscriber principal)
    (amount uint)
    (currency (string-ascii 10))
    (interval-blocks uint)
    (max-payments (optional uint))
  )
  (let (
      (sid (new-sub-id))
      (tok (map-get? supported-tokens { currency: currency }))
    )
    (asserts! (validate-principal subscriber) ERR_INVALID_INPUT)
    (asserts! (validate-currency currency) ERR_INVALID_INPUT)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (> interval-blocks u0) ERR_INVALID_INPUT)
    (asserts! (is-some tok) ERR_INVALID_TOKEN)
    (asserts! (get is-active (unwrap! tok ERR_INVALID_TOKEN)) ERR_INVALID_TOKEN)

    (map-set subscriptions { subscription-id: sid } {
      merchant: tx-sender,
      subscriber: subscriber,
      amount: amount,
      currency: currency,
      interval-blocks: interval-blocks,
      next-payment-block: (+ stacks-block-height interval-blocks),
      is-active: true,
      payments-made: u0,
      max-payments: max-payments,
    })
    (ok sid)
  )
)

(define-public (process-recurring-payment
    (subscription-id (string-ascii 64))
    (token <sip-010-trait>) ;; used only if currency = SBTC
  )
  (let (
      (s (unwrap! (map-get? subscriptions { subscription-id: subscription-id })
        ERR_UNAUTHORIZED
      ))
      (now stacks-block-height)
      (tok-info (unwrap! (map-get? supported-tokens { currency: (get currency s) })
        ERR_INVALID_TOKEN
      ))
    )
    (asserts! (get is-active s) ERR_INACTIVE_SUBSCRIPTION)
    (asserts! (>= now (get next-payment-block s)) ERR_TOO_EARLY)
    (match (get max-payments s)
      m (asserts! (< (get payments-made s) m) ERR_MAX_PAYMENTS_EXCEEDED)
      true
    )

    (if (is-eq (get currency s) CURRENCY_STX)
      (try! (stx-transfer? (get amount s) (get subscriber s) (get merchant s)))
      (let ((reg (unwrap! (get token-contract tok-info) ERR_INVALID_TOKEN)))
        (asserts! (is-eq reg (contract-of token)) ERR_INVALID_TOKEN)
        (try! (contract-call? token transfer (get amount s) (get subscriber s)
          (get merchant s) none
        ))
      )
    )

    (map-set subscriptions { subscription-id: subscription-id }
      (merge s {
        next-payment-block: (+ now (get interval-blocks s)),
        payments-made: (+ (get payments-made s) u1),
      })
    )
    (ok true)
  )
)

;; read-only functions

(define-read-only (get-subscription (subscription-id (string-ascii 64)))
  (map-get? subscriptions { subscription-id: subscription-id })
)

(define-read-only (is-token-supported (currency (string-ascii 10)))
  (match (map-get? supported-tokens { currency: currency })
    info (get is-active info)
    false
  )
)
