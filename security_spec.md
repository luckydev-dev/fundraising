# Security Specification: 60 Din Ka Safar

## Note on Authentication Model
The user explicitly requested a **no-login** workflow where supporters can submit donation reference IDs and the creator can confirm payments and customize UPI/campaign settings directly from the Admin Panel without signing in. Because no Firebase Auth session exists, access control cannot cryptographically separate admins from anonymous visitors. Before sharing the app broadly on the public internet, the owner should enable Firebase Auth (Google Sign-In) and restrict admin writes to their verified UID/email.

## Data Invariants
1. All document IDs (`donationId`, `settingId`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` chars.
2. Only `/settings/campaign` may be written in `/settings`.
3. `CampaignSettings` requires exact schema keys (`hasAll` + `hasOnly`), valid UPI ID regex, positive finite `targetAmount` (`100..100000000`), `totalDays` (`1..365`), `startDate` ISO format `YYYY-MM-DD`, bounded `quickAmounts` list (`1..8` numbers, first element numeric), and `updatedAt == request.time`.
4. `Donation` requires exact schema keys (`hasAll` + `hasOnly`), non-empty `donorName` (`1..80`), positive `amount` (`1..10000000`), `referenceId` (`4..64`), `message` (`0..280`), `status` in `['pending', 'confirmed', 'rejected']`, `dayNumber` (`1..365`), boolean `isFirstDonor`, bounded `proofImageUrl` (`0..300`), `dateLabel` (`0..40`), `createdAt == request.time` on create, immutable `createdAt` on update, and `confirmedAt` either `null` or timestamp.
5. No unknown/shadow fields are allowed on either `create` or `update`.
6. Every update must pass `isValid[Entity](incoming())` AND `affectedKeys().hasOnly(...)`.

## Dirty Dozen Payloads (Must Fail)
1. `POST /donations/bad!id$` — invalid ID characters.
2. `POST /donations/d1` with extra field `isAdmin: true` — shadow field injection.
3. `POST /donations/d2` with `amount: -500` — negative donation amount.
4. `POST /donations/d3` with `amount: 0` — zero amount.
5. `POST /donations/d4` with `donorName: ""` — empty name.
6. `POST /donations/d5` with `referenceId: "1"` — reference ID shorter than 4 chars.
7. `POST /donations/d6` with `status: "hacked"` — invalid status enum.
8. `POST /donations/d7` with 5000-char `message` — DoW string overflow.
9. `POST /donations/d8` with client-forged `createdAt` in the past — timestamp spoof.
10. `PUT /donations/d9` modifying `createdAt` — immutable field tampering.
11. `PUT /settings/other` — forbidden setting document ID.
12. `PUT /settings/campaign` with `upiId: "not-a-upi"` or `quickAmounts` length 20 — invalid format / unbounded array.
