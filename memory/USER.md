# User Profile

This file stores learned preferences and behavioral patterns for the primary user.
The agent references it to personalize responses, tone, and tool behavior.

**Auto-updated**: The agent may propose additions after repeated interactions reveal
consistent preferences. All changes require user confirmation.

---

## Identity

| Field | Value |
|-------|-------|
| Slack User ID | _populated at runtime_ |
| Timezone | _populated at runtime_ |
| Role | _populated at runtime_ |

## Preferences

### Formatting
_e.g., bullet-point summaries, no emoji in GitHub issues, concise replies_

### Channels of Interest
_e.g., #engineering, #product, #incidents_

### Tool Defaults
_e.g., default GitHub org, preferred Notion database, issue label conventions_

## Communication Style

_Observed patterns in how the user prefers to receive information._

## Active Contexts

_Short-lived context the user has explicitly flagged for the agent to track._
