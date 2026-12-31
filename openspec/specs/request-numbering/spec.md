# request-numbering Specification

## Purpose
Allocates the human-readable reference number that every MIS request carries (DMR, Wi-Fi, Share Folder, Network, VPN, FortiClient), guaranteeing each reference is unique and never goes backwards for a given request type and year.

## Requirements

### Requirement: Unique reference per request type and year

The system SHALL allocate a reference of the form `<PREFIX>-<YYYY>-<NNNN>` to each newly submitted request, where the prefix identifies the request type and the year is the year of submission. No two requests of the same type may share a reference within the same year.

#### Scenario: Consecutive submissions

- **WHEN** three DMR requests are submitted in sequence in 2026
- **THEN** they receive `DMR-2026-0001`, `DMR-2026-0002` and `DMR-2026-0003`

#### Scenario: Types are numbered independently

- **WHEN** a Wi-Fi request is submitted after three DMR requests
- **THEN** the Wi-Fi request receives `WIFI-2026-0001`

#### Scenario: Year rollover restarts the sequence

- **WHEN** the first request of a new year is submitted
- **THEN** its sequence starts at `0001` for that year while earlier years keep their numbers

### Requirement: Numbers are never reused

The system SHALL derive the next sequence from the highest existing reference of that prefix and year, not from the number of stored records, so that deleting old requests never causes a previously issued reference to be issued again.

#### Scenario: Deletion does not lower the sequence

- **WHEN** `DMR-2026-0007` exists, `DMR-2026-0003` is deleted, and a new DMR request is submitted
- **THEN** the new request receives `DMR-2026-0008`

#### Scenario: Sequence continues after the register is emptied

- **WHEN** every DMR request of 2026 has been deleted and a new DMR request is submitted
- **THEN** the new request receives a reference no lower than `DMR-2026-0001` and the submission succeeds

### Requirement: Concurrent submissions never collide

The system SHALL reject any attempt to store a duplicate reference and SHALL retry the submission once with a freshly allocated reference, so simultaneous submissions each receive a distinct number instead of one of them failing.

#### Scenario: Two requests arrive at the same moment

- **WHEN** two requests of the same type are submitted concurrently and both are allocated the same reference
- **THEN** one submission keeps the reference, the other is renumbered, and both submissions succeed with distinct references

#### Scenario: Retry succeeds

- **WHEN** a submission is renumbered after a duplicate-reference rejection
- **THEN** the stored request carries the new reference and the earlier, already-issued reference is unchanged

#### Scenario: Retry exhausted

- **WHEN** the freshly allocated reference is also already taken
- **THEN** the submission fails with an error that identifies the reference conflict, and no request is stored with a duplicate reference
