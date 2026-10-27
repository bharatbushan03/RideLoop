# Offer-ride document verification

Users can search for rides and request a seat without submitting vehicle documents.

## Required before publishing

The mobile app collects two submissions:

1. Vehicle details plus the vehicle registration certificate (RC)
2. Active vehicle insurance policy

Each submission is stored as `pending` and appears in the platform or organization-admin dashboard with its uploaded document and structured details. A platform admin or the member's organization admin can approve or reject each submission with feedback. A user can publish an active ride only when both submissions are `verified` and not expired.

Identity verification, driving-licence verification, and background checks are not required to offer a ride.

The publish trigger and `driver_verification_complete()` function enforce this rule in the database. Ride search filters out rides whose driver does not have both approved document categories, but it does not check the searching rider's document status. Seat requests remain available to active, unverified riders.
