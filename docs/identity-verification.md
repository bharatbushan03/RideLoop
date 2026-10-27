# Account verification

GreenCommute does not perform government-ID or KYC verification.

After a member completes registration, the account is marked `verified` automatically. This status
confirms that registration and the authenticated contact flow completed; it is not a government-ID
claim.

Offering a ride has a separate review requirement:

1. Vehicle details and the vehicle registration certificate (RC).
2. An active vehicle insurance document.

Each document is uploaded by the member and reviewed by a platform admin or the member's
organization admin. Both documents must be approved before the member can publish an active ride.

The legacy identity-verification tables and enum values remain in the database for migration
compatibility, but their client entry points are disabled and they do not control account status or
ride publishing.
