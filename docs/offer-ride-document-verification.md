# Offer-ride document verification

Users can search for rides and request a seat without submitting vehicle documents.

## Required before publishing

The mobile app collects the vehicle details plus the vehicle registration certificate (RC).

The submission is stored as `pending` and appears in the platform or organization-admin dashboard with its uploaded document and structured details. A platform admin or the member's organization admin can approve or reject it with feedback. A user can publish an active ride when the chosen vehicle RC is `verified`. Insurance is not required.

Identity verification, driving-licence verification, and background checks are not required to offer a ride.

The publish trigger and `driver_verification_complete()` function enforce this rule in the database. Ride search filters out rides whose driver has no approved vehicle RC, but it does not check the searching rider's document status. Seat requests remain available to active, unverified riders.
