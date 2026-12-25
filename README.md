# Offline Report Kit

Four dashboards for inspecting saved API responses in your browser. Start with a synthetic example, import a JSON file and export a filtered table. The dashboards work offline without a server, account or API key.

**[Download the kit](https://github.com/sammi1223/offline-report-kit/archive/refs/heads/main.zip)** · [Source history](https://github.com/sammi1223/offline-report-kit/commits/main/)

## Get started

1. Extract the ZIP and open **index.html** in a browser. Keep the five HTML files together so you can switch reports.
2. Select a dashboard. Explore its sample or choose **Open JSON file** to read an authorized export up to 10 MiB.
3. Filter the rows, then select **Export filtered JSON** before leaving the report. The output contains all matching rows, including those outside the visible page. Summary cards reflect the selection before text search.

Each report accepts an array of records or the named array in the table below. Combine pages first and remove duplicate IDs. Results describe only the supplied snapshot. Keep private exports out of Git.

| Dashboard | Input | What to look for |
| --- | --- | --- |
| [Plane](plane.html) | Work items in `results` with `expand=state` | Late tasks, deadlines through day seven and unscheduled work. Uses UTC dates and excludes closed, cancelled, archived and draft items. |
| [Langfuse](langfuse.html) | Saved `/api/public/traces` data with names and at least two releases in `data` | P95 latency by nearest rank and mean cost per trace. Increases above 10% trigger review. Missing values are excluded per metric and flagged. |
| [Zulip](zulip.html) | Channel messages in `messages` from `/api/v1/messages` | Unread topics by channel for the exporting user. Direct messages are skipped. Topic and channel names remain in the output. |
| [Formbricks](formbricks.html) | Responses from `/api/v3/responses` in `data` | Completion by survey and number of fields saved. Partial responses can resume. Field counts alone cannot identify an exit question. |

## Development

The HTML files contain all runtime code. Test dependencies require Node.js 24 and npm. Run `npm ci`, then `npm test` for the jsdom suite. With Google Chrome installed, `npm run test:browser` checks the launcher, layout, JSON imports and downloads at 390 and 1280 pixels.

## Credits and history

Maintained by [@sammi1223](https://github.com/sammi1223). This standalone repository brings together four AI-assisted reporting tools originally added to the forks linked below. The launcher and test suite connect them here. The upstream applications and their Git histories remain in their own repositories. These tools run independently and have no official affiliation with the upstream teams.

| Upstream project and contributors | Original dashboard addition |
| --- | --- |
| [Plane](https://github.com/makeplane/plane) | [Deadline tracker](https://github.com/sammi1223/plane/commit/27d5d5244195123ffa758e456164fae3399d3bee) |
| [Langfuse](https://github.com/langfuse/langfuse) | [Release comparison](https://github.com/sammi1223/langfuse/commit/7a30adc233e4b20457b97e66126451bede0f358c) |
| [Zulip](https://github.com/zulip/zulip) | [Topic handoff](https://github.com/sammi1223/zulip/commit/b16790a6b59611efa1fefa41c62546fc1d38c7a4) |
| [Formbricks](https://github.com/formbricks/formbricks) | [Completion report](https://github.com/sammi1223/formbricks/commit/9fab63bbae3c196b4062751d8e82927511a3128f) |
