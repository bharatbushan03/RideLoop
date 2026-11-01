# Account verification

GreenCommute does not perform government-ID or KYC verification.

After a member completes registration, the account is marked `verified` automatically. This status
confirms that registration and the authenticated contact flow completed; it is not a government-ID
claim.

Offering a ride has a separate review requirement: vehicle details and the vehicle registration
certificate (RC). The member uploads the RC, and a platform admin or the member's organization
admin reviews it. An approved RC is enough to publish an active ride. Insurance is not required.

The legacy identity-verification tables and enum values remain in the database for migration
compatibility, but their client entry points are disabled and they do not control account status or
ride publishing.
