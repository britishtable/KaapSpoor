# Privacy policy and account deletion

Decided with the owner on 2026-12-19, before accounts are switched on for the public site.

## Why

The server is live and the app can sign people up. Nobody outside should be able to until they can
read what is kept about them and remove it. The Play Store also requires deletion to be possible
from outside the app; the website's Account page is that place.

## Account deletion

**Where:** a "Delete account" button on the Account page (website and app), which opens a confirm
step asking for the password and offering one choice, off by default: *Also remove my reviews and
reports*. The owner chose to let each person decide.

**Server:** `POST /api/v1/me/deletion` with `{ password, removeContributions }`, answering 204.
A wrong password is 403 and changes nothing. An account with no password (provider sign-in, later)
needs only its valid token. In one transaction:

- the account row stays as a marker: email and password removed, display name "Former member",
  `deleted_at` set. The email is free to register again. Every sign-in token and provider identity
  is deleted. Every endpoint already refuses a deleted account.
- hikes with no review are deleted.
- `removeContributions` true: every hike, every report the person filed (with the confirmations
  others gave it) and every confirmation they gave are deleted.
- `removeContributions` false: a reviewed hike keeps its route, date and review answers, written
  notes included; its private notes, plan and times are removed. Reports and confirmations stay,
  no longer tied to a hike. Both already show as "Former member".

**App:** on success the device signs out. Hikes on the device stay, as with signing out.

**Approaches considered:** the marker row (chosen: no change to the database's shape, and the
public queries already handle it); allowing ownerless rows (a migration for the same result);
deleting everything always (loses trail information others rely on, and the owner wanted a choice).

## Privacy policy

A page at `/privacy`, linked from the Account page beside the sign-up button and from the delete
step. Plain language, written against POPIA. Responsible party: Student Trove, contact
`developer@studenttrove.co.za`. It says what is collected and why, what never leaves the device,
where data is kept (Neon and Fly.io, Frankfurt), what is public, how to export and delete, and how
to complain to the Information Regulator. Every claim is checked against the code. It is a careful
draft, not legal advice; the owner has it checked before a wide launch.

## Not in this step

Terms of use and the content licence; Google sign-in; email verification and password reset.
