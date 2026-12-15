# deliverables.toml

A project's main outputs, the things it exists to make (an app, a site, a book), are declared as deliverables in `deliverables.toml` in the project's root. The app lists them at the top of the project's overview and opens each as an app of its own, with its own window, which keeps running when the app quits or restarts. What the work produces along the way (an analysis, a proposal, a board of options) is a report: declared the same way under `[[report]]` instead of `[[deliverable]]`, and listed lower down and smaller, so it can be found without crowding the main outputs. The agent adds an entry when it produces either, and keeps it current when how it runs changes.

Each entry has a `name`, an optional `description`, and exactly one of:

- `open`: a file in the project. A markdown document opens in the editor; any other file, such as an HTML page, opens as it is.
- `run`: a command that serves it, run in `cwd` (the project root if left out). `{port}` in the command is replaced by a free port, which is also in the `PORT` environment variable; a server that always uses one port gives it as `port` instead. `path` is the page to open on it (`/` if left out).

```toml
[[deliverable]]
name = "Planner"
description = "The web app"
run = "npm run dev -- --host 127.0.0.1 --port {port} --strictPort"
cwd = "web"

[[report]]
name = "Market analysis"
open = "analysis/report.md"
```

Prefer `{port}` to a fixed port, and bind the server to `127.0.0.1`. The app asks the person once before it first runs a project's command, keeps each deliverable on the same port between runs (so anything it stores in the browser survives), opens a fixed-port server that is already running instead of starting a second one, stops the command and everything it started when the deliverable's window closes, and brings a deliverable that is already running to the front instead of starting it again. An entry the app cannot use is shown with what is wrong with it.
