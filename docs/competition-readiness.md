# Build with Codex submission review

Reviewed on 16 December 2026. The project has a local judge walkthrough. Submission status is unconfirmed.

## What the organizer publishes

The [GeeksforGeeks × OpenAI event page](https://www.geeksforgeeks.org/build-with-codex) describes an invitation process for working software professionals with at least one year of full-time experience. It describes a 90-minute session, building with Codex and a short submission period after the session. GfG also describes a month-long contest. Use the cohort instructions to determine which deadline applies.

The public page mentions a live repository, public post and deployment. It does not specify the judging rubric, evidence filename or template, exact submission deadline, required URLs or video format. Those details need the participant brief. The following checklist is for this project.

## Before submitting

- [ ] Check the invitation, attendance record, official submission URL, deadline and time zone. Confirm how existing work, workshop changes and later improvements must be identified.
- [ ] Compare [codex_evidence.md](../codex_evidence.md) with the supplied evidence instructions, including spelling and capitalization. Keep the actual work dates.
- [ ] Make sure the intended submission revision on GitHub includes the field analyzer, tests, README, lockfile and evidence. Open the repository with the same access a judge will have.
- [ ] Rehearse the [judge walkthrough](../README.md#try-the-comparison-workflow) in a browser from a clean checkout. Check both narrow and wide layouts, keyboard navigation, downloads and offline comparison.
- [ ] Confirm the organizer's expectations for a hosted link, public post and recording. Test any supplied URLs while signed out. The local mock registry is designed for development and has no user accounts.
- [ ] Submit through the organizer's form and keep the confirmation.

## Suggested project summary

DevPulse Studio helps a frontend developer find where an API change could break checkout. Compare two JSON responses and trace the affected fields to specific JavaScript or TypeScript files, lines and columns. Export a regression test, validate a mock and check a compatible revision. Comparison and source analysis run locally.

## Suggested public post

An API can return HTTP 200 and still break checkout. I built DevPulse Studio with Codex to trace changed JSON fields back to the frontend code that reads them. The sample catches a numeric ID becoming a string and two missing fields. It then shows how to keep both new fields while restoring compatibility. The project includes a runnable Node regression test and a record of the checks I ran.

Add the verified project link and any event-specific attribution before publishing.
