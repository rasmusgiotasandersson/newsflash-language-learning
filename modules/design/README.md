# Hemvist module: design

An optional module for [Hemvist](https://github.com/rasmusgiotasandersson/hemvist-core) projects that make something people will see: an app, a site, a deck, a product with a name. [design.md](design.md) is the working instructions; `contrast.py` computes WCAG contrast ratios.

Install it in a project that carries Hemvist core:

```bash
uv run .hemvist/scripts/module.py add design https://github.com/rasmusgiotasandersson/hemvist-module-design
```

The command reviews the module first and installs it, at exactly the commit reviewed, only when run again with `--apply <commit>`. It lands in `modules/design/`, and the project's root `AGENTS.md` points to `modules/design/design.md`.

Declared capabilities: `instructions` (the markdown) and `scripts` (`contrast.py`, standard library only). MIT licence.
