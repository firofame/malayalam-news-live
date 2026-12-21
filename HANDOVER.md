# Handover

Static dashboard of Malayalam YouTube live news channels.

## Decisions (why)

- Channels keyed by channel ID with `live_stream?channel=`, so video IDs never go stale.
- Controls reduced to play/pause + volume; YouTube link dropped; broken streams auto-skipped.
- Local dashboard server binds to loopback only.

## Rejected options

- None recorded yet. Add them here as they come up.
