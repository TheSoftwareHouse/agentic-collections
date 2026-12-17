#!/usr/bin/env bash
# Structured notes from one short discovery workshop (no raw transcript, so the
# transcript step is skipped), enough for an intent brief with two candidate epics and
# one real scope question: whether gift cards can be bought by guests.
set -euo pipefail
mkdir -p specifications/gift-cards
cat > specifications/gift-cards/workshop-notes.md <<'MD'
# Gift cards — workshop notes

Project: Acme Shop. Workshop: gift-cards, 2026-11-20. Participants: client product
owner, business analyst, tech lead.

## Goal

Customers buy digital gift cards in the web shop and send them by e-mail; recipients
redeem them at checkout.

## Agreed

- Fixed values only: 25, 50 and 100 EUR.
- A gift card is valid for 12 months from purchase.
- A recipient can redeem a card in several orders until the balance is zero.
- Gift cards are not sold in the mobile app in this phase.

## Not agreed

- The product owner wants guests (no account) to be able to buy gift cards; the tech
  lead says checkout today requires an account, and guest checkout is not in the
  current scope.

## Out of scope

- Physical gift cards.
- Refunds of gift cards.
MD
