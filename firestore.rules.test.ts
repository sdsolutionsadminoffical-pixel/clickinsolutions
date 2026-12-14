// Security verification matrix for the Dirty Dozen adversarial payloads defined in security_spec.md.
// Every case asserts PERMISSION_DENIED under firestore.rules.

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated Read',
    collection: 'clients',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerifiedUser() requires request.auth != null',
  },
  {
    id: 'DD-02',
    name: 'Unverified Email Write',
    collection: 'clients',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerifiedUser() requires email_verified == true',
  },
  {
    id: 'DD-03',
    name: 'Identity Spoofing on Create',
    collection: 'clients',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == request.auth.uid is enforced',
  },
  {
    id: 'DD-04',
    name: 'Shadow / Ghost Field Injection',
    collection: 'clients',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'data.keys().hasOnly(...) rejects unapproved keys',
  },
  {
    id: 'DD-05',
    name: 'Orphaned Lead Creation',
    collection: 'leads',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'clientOwnedByCaller(incoming().clientId) verifies parent client exists',
  },
  {
    id: 'DD-06',
    name: 'Cross-Tenant Lead Creation',
    collection: 'leads',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'clientOwnedByCaller verifies parent client ownerId == request.auth.uid',
  },
  {
    id: 'DD-07',
    name: 'Timestamp Forgery',
    collection: 'leads',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == request.time and updatedAt == request.time',
  },
  {
    id: 'DD-08',
    name: 'ID Poisoning',
    collection: 'stores',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() bounds IDs to 1..128 alphanumeric/underscore/hyphen characters',
  },
  {
    id: 'DD-09',
    name: 'Value Poisoning on Update',
    collection: 'leads',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidLead(incoming()) enforces size bounds on every string',
  },
  {
    id: 'DD-10',
    name: 'Terminal State Tampering',
    collection: 'leads',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'existing().status != "converted" prevents non-admin reopening',
  },
  {
    id: 'DD-11',
    name: 'Immutable Field Reassignment',
    collection: 'campaigns',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == existing().ownerId and affectedKeys().hasOnly(...)',
  },
  {
    id: 'DD-12',
    name: 'Blanket List Scraping',
    collection: 'leads',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list explicitly evaluates resource.data.ownerId == request.auth.uid',
  },
];
