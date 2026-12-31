# AuraNav Firestore Security Specification (Multi-User & Public Contributions)

## 1. Access Control Model & Data Invariants

1. **Default-Deny Safety Net**: All unmatched Firestore paths are denied (`allow read, write: if false`).
2. **Verified Identity Mandate**: Every read/write on user data and contributions requires a verified Google Auth account (`request.auth != null && request.auth.token.email_verified == true`).
3. **Strict PII Isolation (Split-Collection Strategy)**:
   - Private PII (`email`, `emergencyContactName`, `emergencyContactPhone`, `conanpPermitId`, `callSignOrPlate`) lives exclusively in `/users/{userId}` and is strictly owner-only (`get`, `create`, `update`, `delete`; `list` is permanently `false`).
   - User-owned operational data (`/users/{userId}/trips`, `/transects`, `/fieldNotes`, `/sightings`) requires the Master Gate `exists(/databases/$(database)/documents/users/$(userId))`, exact path-to-owner UID binding, and bounded list queries (`request.query.limit <= 200`).
   - Public Citizen Science contributions live in a separate PII-free collection (`/publicSightings/{sightingId}`) with zero email/phone/permit fields.
4. **Tiered RBAC & Bootstrapped Admin**:
   - Admins/moderators are stored in `/admins/{adminUid}` (plus bootstrapped project owner `ooto.outoftheoffice@gmail.com` strictly gated by `request.auth.token.email_verified == true`).
   - Non-admins cannot create, edit, or delete `/admins/{adminUid}` records (prevents privilege escalation).
5. **Moderated Public Contributions & Terminal State Locking**:
   - Contributors can only create `/publicSightings/{sightingId}` with `moderationStatus == 'pending_review'` and `verifiedBy == ''`.
   - Public/other-user reads (`get`/`list`) on `/publicSightings` only expose documents where `moderationStatus == 'verified'`. Unverified or flagged submissions are visible only to the contributor or an admin.
   - Contributors can edit their own submission only while `moderationStatus in ['pending_review', 'flagged']` and cannot self-verify or alter `verifiedBy`.
   - Once `moderationStatus == 'archived'`, only an admin can mutate the record (terminal state lock).
6. **Temporal, URL & Value Integrity**:
   - All `createdAt` / `updatedAt` timestamps must match server `request.time`; `createdAt`, `id`, `uid`, `ownerId`, and `contributorId` are immutable after creation.
   - `email` in `/users/{userId}` must be empty or match `request.auth.token.email`.
   - `photoUrl` must be empty or a valid `https://` URL (blocks `javascript:` / `data:` injection).
   - Every string has an explicit `.size()` ceiling, every array has a `.size()` ceiling + element validation, and every document ID matches `^[a-zA-Z0-9_-]{1,128}$`.

---

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)

1. **Identity Spoofing (Cross-Tenant Create)**: User A (`uid: "userA"`) tries to create `/users/userA/sightings/s1` with `{ ownerId: "userB", ... }` or `/publicSightings/p1` with `{ contributorId: "userB", ... }`.
2. **Email Spoofing / Unverified Admin Claim**: Attacker with `email: "ooto.outoftheoffice@gmail.com"` and `email_verified: false` tries to approve `/publicSightings/p1` or read `/admins/admin1`.
3. **Self-Assigned Admin Escalation**: Regular verified user tries to create `/admins/{theirUid}` with `{ role: "admin", ... }`.
4. **Shadow / Ghost Field Injection**: Owner updates `/users/{uid}` adding `{ isAdmin: true }` or creates `/publicSightings/p1` adding `{ isOfficial: true }`.
5. **State Shortcutting (Self-Verification)**: Verified contributor creates `/publicSightings/p1` with `{ moderationStatus: "verified", verifiedBy: "userA" }` to bypass scientific review.
6. **Terminal State Violation**: Contributor attempts to edit `/publicSightings/p1` after an admin sets `moderationStatus: "archived"` (or after `moderationStatus: "verified"`).
7. **PII Blanket Read / User Scraping**: Verified User B attempts `get(/users/userA)` or `list(/users)` to harvest emails and emergency phone numbers.
8. **Unmoderated Public Read Leak**: Unauthenticated visitor or User B attempts `get(/publicSightings/p1)` or `list(/publicSightings)` where `moderationStatus == "pending_review"`.
9. **XSS / Protocol Injection via `photoUrl`**: Verified user saves a sighting with `{ photoUrl: "javascript:alert(document.cookie)" }` or `{ photoUrl: "data:text/html,<script>..." }`.
10. **ID Poisoning & Resource Exhaustion**: Attacker attempts to create `/users/{uid}/trips/{150-char-junk-id}` or write a 500-item `waypoints` array or 20KB `notes` string.
11. **Timestamp Forgery / Immutable Field Tampering**: Owner creates a trip with a backdated client `createdAt` (`!= request.time`) or updates `createdAt` / `ownerId` on an existing document.
12. **Unbounded Query Scraping (Denial of Wallet)**: User runs `getDocs(collection(db, "publicSightings"))` without a `.limit()` or with `limit(500)` exceeding the rule cap (`<= 100`).
