# deliverables.toml

What a project produces (apps, pages, documents) is declared in `deliverables.toml` in the project's root. The app lists the entries at the top of the project's overview and opens each in a window of its own. The agent adds an entry whenever it produces something to be used or looked at, and keeps it current when how it runs changes.

Each entry has a `name`, an optional `description`, and exactly one of:

- `open`: a file in the project. A markdown document opens in the editor; any other file, such as an HTML page, opens as it is.
- `run`: a command that serves it, run in `cwd` (the project root if left out). `{port}` in the command is replaced by a free port, which is also in the `PORT` environment variable; a server that always uses one port gives it as `port` instead. `path` is the page to open on it (`/` if left out).

```toml
[[deliverable]]
name = "Planner"
description = "The web app"
run = "npm run dev -- --host 127.0.0.1 --port {port} --strictPort"
cwd = "web"

[[deliverable]]
name = "Report"
open = "analysis/report.md"
```

Prefer `{port}` to a fixed port, and bind the server to `127.0.0.1`. The app asks the person once before it first runs a project's command, keeps each deliverable on the same port between runs (so anything it stores in the browser survives), opens a fixed-port server that is already running instead of starting a second one, and stops the command and everything it started when the window closes. An entry the app cannot use is shown with what is wrong with it.
