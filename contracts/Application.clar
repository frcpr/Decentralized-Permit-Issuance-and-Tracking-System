(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-TEMPLATE-ID u101)
(define-constant ERR-INVALID-DOCUMENT-HASH u102)
(define-constant ERR-INVALID-DESCRIPTION u103)
(define-constant ERR-INVALID-APPLICATION-FEE u104)
(define-constant ERR-APPLICATION-ALREADY-EXISTS u105)
(define-constant ERR-APPLICATION-NOT-FOUND u106)
(define-constant ERR-INVALID-STATUS u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-INVALID-APPLICANT u109)
(define-constant ERR-INVALID-PERMIT-TYPE u110)
(define-constant ERR-INVALID-LOCATION u111)
(define-constant ERR-INVALID-DURATION u112)
(define-constant ERR-INVALID-AMOUNT u113)
(define-constant ERR-INVALID-CURRENCY u114)
(define-constant ERR-INVALID-START-DATE u115)
(define-constant ERR-INVALID-END-DATE u116)
(define-constant ERR-INVALID-RENEWAL-FEE u117)
(define-constant ERR-INVALID-UPDATE-PARAM u118)
(define-constant ERR-MAX-APPLICATIONS-EXCEEDED u119)
(define-constant ERR-INVALID-USER-ROLE u120)

(define-data-var next-application-id uint u0)
(define-data-var max-applications uint u10000)
(define-data-var application-fee uint u500)
(define-data-var authority-contract (optional principal) none)

(define-map applications
  uint
  {
    applicant: principal,
    template-id: uint,
    document-hash: (buff 32),
    description: (string-utf8 500),
    timestamp: uint,
    status: uint,
    permit-type: (string-utf8 50),
    location: (string-utf8 100),
    duration: uint,
    amount: uint,
    currency: (string-utf8 20),
    start-date: uint,
    end-date: uint,
    renewal-fee: uint
  }
)

(define-map applications-by-hash
  (buff 32)
  uint)

(define-map application-updates
  uint
  {
    update-description: (string-utf8 500),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-application (id uint))
  (map-get? applications id)
)

(define-read-only (get-application-updates (id uint))
  (map-get? application-updates id)
)

(define-read-only (is-application-registered (hash (buff 32)))
  (is-some (map-get? applications-by-hash hash))
)

(define-private (validate-template-id (id uint))
  (if (> id u0)
      (ok true)
      (err ERR-INVALID-TEMPLATE-ID))
)

(define-private (validate-document-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-DOCUMENT-HASH))
)

(define-private (validate-description (desc (string-utf8 500)))
  (if (and (> (len desc) u0) (<= (len desc) u500))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-permit-type (type (string-utf8 50)))
  (if (or (is-eq type "building") (is-eq type "event") (is-eq type "environmental"))
      (ok true)
      (err ERR-INVALID-PERMIT-TYPE))
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-duration (dur uint))
  (if (> dur u0)
      (ok true)
      (err ERR-INVALID-DURATION))
)

(define-private (validate-amount (amt uint))
  (if (>= amt u0)
      (ok true)
      (err ERR-INVALID-AMOUNT))
)

(define-private (validate-currency (cur (string-utf8 20)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-start-date (start uint))
  (if (>= start block-height)
      (ok true)
      (err ERR-INVALID-START-DATE))
)

(define-private (validate-end-date (end uint) (start uint))
  (if (> end start)
      (ok true)
      (err ERR-INVALID-END-DATE))
)

(define-private (validate-renewal-fee (fee uint))
  (if (>= fee u0)
      (ok true)
      (err ERR-INVALID-RENEWAL-FEE))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-NOT-AUTHORIZED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-applications (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-APPLICATIONS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-NOT-AUTHORIZED))
    (var-set max-applications new-max)
    (ok true)
  )
)

(define-public (set-application-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-APPLICATION-FEE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-NOT-AUTHORIZED))
    (var-set application-fee new-fee)
    (ok true)
  )
)

(define-public (submit-application
  (template-id uint)
  (document-hash (buff 32))
  (description (string-utf8 500))
  (permit-type (string-utf8 50))
  (location (string-utf8 100))
  (duration uint)
  (amount uint)
  (currency (string-utf8 20))
  (start-date uint)
  (end-date uint)
  (renewal-fee uint)
)
  (let (
        (next-id (var-get next-application-id))
        (current-max (var-get max-applications))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-APPLICATIONS-EXCEEDED))
    (try! (validate-template-id template-id))
    (try! (validate-document-hash document-hash))
    (try! (validate-description description))
    (try! (validate-permit-type permit-type))
    (try! (validate-location location))
    (try! (validate-duration duration))
    (try! (validate-amount amount))
    (try! (validate-currency currency))
    (try! (validate-start-date start-date))
    (try! (validate-end-date end-date start-date))
    (try! (validate-renewal-fee renewal-fee))
    (asserts! (is-none (map-get? applications-by-hash document-hash)) (err ERR-APPLICATION-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-NOT-AUTHORIZED))))
      (try! (stx-transfer? (var-get application-fee) tx-sender authority-recipient))
    )
    (map-set applications next-id
      {
        applicant: tx-sender,
        template-id: template-id,
        document-hash: document-hash,
        description: description,
        timestamp: block-height,
        status: u0,
        permit-type: permit-type,
        location: location,
        duration: duration,
        amount: amount,
        currency: currency,
        start-date: start-date,
        end-date: end-date,
        renewal-fee: renewal-fee
      }
    )
    (map-set applications-by-hash document-hash next-id)
    (var-set next-application-id (+ next-id u1))
    (print { event: "application-submitted", id: next-id })
    (ok next-id)
  )
)

(define-public (update-application
  (application-id uint)
  (update-description (string-utf8 500))
)
  (let ((app (map-get? applications application-id)))
    (match app
      a
        (begin
          (asserts! (is-eq (get applicant a) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-description update-description))
          (map-set applications application-id
            {
              applicant: (get applicant a),
              template-id: (get template-id a),
              document-hash: (get document-hash a),
              description: update-description,
              timestamp: block-height,
              status: (get status a),
              permit-type: (get permit-type a),
              location: (get location a),
              duration: (get duration a),
              amount: (get amount a),
              currency: (get currency a),
              start-date: (get start-date a),
              end-date: (get end-date a),
              renewal-fee: (get renewal-fee a)
            }
          )
          (map-set application-updates application-id
            {
              update-description: update-description,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "application-updated", id: application-id })
          (ok true)
        )
      (err ERR-APPLICATION-NOT-FOUND)
    )
  )
)

(define-public (get-application-count)
  (ok (var-get next-application-id))
)

(define-public (check-application-existence (hash (buff 32)))
  (ok (is-application-registered hash))
)