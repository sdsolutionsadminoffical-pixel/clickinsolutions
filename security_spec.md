# Security Specification: Click In Solutions Marketing Portal

## 1. Data Invariants
1. **Verified Ownership**: Every document in `clients`, `leads`, `campaigns`, `stores`, and `photos` must carry an `ownerId` matching the authenticated, email-verified user (`request.auth.uid`) or be accessed by a verified admin.
2. **Parent Client Integrity**: No `Lead`, `Campaign`, `StoreLocation`, or `StorePhoto` document can be created without referencing an existing `clients/{clientId}` document owned by the creating user (or an admin).
3. **Immutable Audit Fields**: `ownerId`, `clientId` (on child collections), and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Terminal State Locking**: A `Lead` with `status == 'converted'` and a `Campaign` with `status == 'completed'` cannot be modified by non-admin users.
5. **Bounded Payloads**: Every string field has strict `.size()` bounds; no arbitrary JSON or base64 blobs are permitted in Firestore.
6. **Admin Isolation**: Only verified admin (`sdsolutions.adminoffical@gmail.com` with `email_verified == true` or existence in `/admins/{uid}`) can perform admin overrides; `/admins` is read-only to clients.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get('/clients/c1')` when `request.auth == null`.
2. **Unverified Email Write**: `create('/clients/c1', validClient)` when `request.auth.token.email_verified == false`.
3. **Identity Spoofing on Create**: `create('/clients/c1', { ...validClient, ownerId: 'other_uid' })`.
4. **Shadow / Ghost Field Injection**: `create('/clients/c1', { ...validClient, isAdmin: true })`.
5. **Orphaned Lead Creation**: `create('/leads/l1', { ...validLead, clientId: 'nonexistent_client' })`.
6. **Cross-Tenant Lead Creation**: `create('/leads/l1', { ...validLead, clientId: 'victim_client_id' })` where `victim_client_id` belongs to another user.
7. **Timestamp Forgery**: `create('/leads/l1', { ...validLead, createdAt: pastTimestamp })`.
8. **ID Poisoning**: `create('/stores/' + 'x'.repeat(200), validStore)` or invalid characters like `../bad`.
9. **Value Poisoning on Update**: `update('/leads/l1', { notes: 'a'.repeat(1000), updatedAt: serverTime })` exceeding 400-char limit.
10. **Terminal State Tampering**: `update('/leads/converted_lead', { status: 'new', updatedAt: serverTime })` by non-admin owner.
11. **Immutable Field Reassignment**: `update('/campaigns/camp1', { ownerId: 'attacker', updatedAt: serverTime })`.
12. **Blanket List Scraping**: `list('/leads')` without `where('ownerId', '==', uid)` or reading another user's leads.
