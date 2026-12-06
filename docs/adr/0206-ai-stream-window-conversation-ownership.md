---
type: ADR
id: "0206"
title: "CLI streams belong to their originating window and conversation"
status: active
date: 2026-10-05
---

## Context

ADR-0204 validates native document grants before CLI launch. Cancellation previously resolved only a renderer-supplied event identifier; a stream had no native window/conversation owner, and cancellation before child registration or after a window closed could leave work running. Shared application events also crossed renderer boundaries.

## Decision

Bind each CLI-agent request to a validated tuple of the backend-injected WebviewWindow label, renderer conversation identifier and unique request event name. Start and abort commands receive the conversation identifier separately from provider payloads. The renderer subscribes to its own WebviewWindow event target; the native emitter addresses that exact target.

Reserve ownership synchronously before scheduling blocking work. Reject duplicate active tuples and canceled reservations before entering a worker. A reservation guard removes only its own registry entry and cancels any remaining registered child on completion or unwinding. Child registration refuses canceled streams, stops rejected children and reaps direct children on guard drop. Waiting polls process status without holding the child mutex across a blocking wait so abort can obtain it. Window destruction cancels its streams; application exit cancels all registered streams. Cancellation lookup must match the complete tuple.

Local conversations retain identity across sends and rotate on clear. Epoch checks prevent an asynchronous send/regenerate preparation from starting after clear. Session-backed conversations retain their session identifier. Title generation carries its conversation identifier through the same CLI transport.

## Options considered

- Exact ownership tuple and reservation guard (chosen): isolates cancellation/events and covers queued work before process registration.
- Event identifier alone: does not establish window or conversation ownership.
- Register only after spawning: leaves queued and early-canceled work outside lifecycle cleanup.

## Consequences

Regression tests cover foreign windows/conversations, duplicates, early cancellation, queued window closure, child cleanup and renderer subscription/identity reset. No dependency, user copy or persisted conversation format changes.

This decision covers CLI-agent transport and direct-child ownership. API-model and legacy Claude-chat shared transports, provider builtin filesystem/shell authority, descendant process groups and real-provider acceptance remain original P3/P6 work. A matching tuple does not itself constrain provider tool permissions.
