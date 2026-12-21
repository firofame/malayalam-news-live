# Handover

What the code can't tell you: options we rejected, and why. The code already shows what we chose.

## Rejected options

- Storing stream video IDs: they go stale, so channels are stored by channel ID with `live_stream?channel=`.
- Extra transport controls and a YouTube link: cut down to play/pause and volume.
- A visible header and clock: replaced with a heading only screen readers see.
