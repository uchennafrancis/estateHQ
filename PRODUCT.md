# Product

<!-- impeccable:product-schema 1 -->

Taken from the project document (MIS 403 Prototype and Implementation Strategy Pack) and the README. When a new feature is proposed, find the MVP item or rollout phase it serves.

## Platform

web

## Users

- **Property Manager:** runs the whole portfolio. Adds buildings and units, assigns a Tenancy Officer to each building, and watches expiries and arrears.
- **Tenancy Officer:** looks after assigned buildings. Registers leases and sublets, and records payments.
- **100-year owner:** follows their own units, any sublet, what is owed, and who manages the building.
- **Tenant:** checks rent and maintenance separately, downloads receipts, uploads condition photos, and messages the office.

## Product Purpose

estateHQ(ptms) replaces scattered property records with one shared system for 50 residential buildings (850 two- and three-bedroom units) in Lagos, FCT Abuja, Rivers, Oyo and Enugu. It succeeds when every building has an accountable officer, no expiry or unpaid month goes unseen, and every payment has a receipt.

| MVP | Capability |
|---|---|
| MVP-01 | Multi-state portfolio and officer assignment |
| MVP-02 | Dual-tenure leases and relocation sublets |
| MVP-03 | Separate rent and maintenance ledgers, with receipts |
| MVP-04 | 90/60/30-day expiry, arrears and photo alerts |
| MVP-05 | Tenant and 100-year owner portals |

## Positioning

One unit can hold two tenures at once: a 100-year owner and a tenant who sublets from them. Nothing done to the sublet changes the owner's record.

## Operating Context

Rollout is a two-week pilot in five Lagos buildings, then one state a week. Staff also work from spreadsheets, so units can be imported from CSV.

## Capabilities and Constraints

- Rent and maintenance & sewage are always shown as two balances, never one total.
- Financial records are voided, never deleted.
- The server enforces who sees what. Hiding a control is only a courtesy.
- What is not built yet is listed in README.md.

## Brand Commitments

The name is written estateHQ(ptms). The document assumes estateHQ.com, which belongs to someone else, so the domain is a setting.

## Evidence on Hand

Demo data matches the document's example ($1,050 rent and $315 maintenance owed). There are no real customers, testimonials or live figures. Do not invent any.

## Product Principles

1. Show who holds a unit on both layers, side by side (usability finding UT-02).
2. Keep adding property separate from registering a lease (UT-01).
3. Never merge the two balances (UT-03).
4. Always show owners which officer to contact (UT-04).

## Accessibility & Inclusion

Pages must pass the automated WCAG 2.2 AA checks in `frontend/e2e` and work from 320 px wide.
