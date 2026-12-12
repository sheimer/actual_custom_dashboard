# Contributor guidance

- Write all repository Markdown in English.
- Follow the requested scope. Make the smallest complete change that works
  through the normal user-facing entry point.
- Prefer readable JavaScript, descriptive names, and straightforward control
  flow. Add a helper or dependency when it solves a concrete problem in the
  current change.
- Keep Actual access on the server. Keep secrets, private budget copies, real
  budget account identifiers, and financial data out of Git, fixtures, and
  logs. Use synthetic data for development and tests.
- Test behavior where mistakes would affect report correctness. Run the
  relevant checks and report what you verified.
- Review the diff for unused code and unnecessary complexity. Keep the
  [README](README.md) and [implementation plan](docs/plans/001-initial-dashboard.md)
  accurate when behavior or setup changes.

## Optional parent workspace context

When this repository is checked out inside the personal finance
workspace, an additional `../AGENTS.md` may exist.

- For deployment, Actual integration, or cross-project work, consult
  the relevant parent workspace guidance and documentation if available.
- Keep this repository independently usable without the parent workspace.
- Apply instructions specific to the Actual fork only when working
  on that fork.
- Keep private workspace documentation, project state, credentials,
  and financial data outside this repository.
- Prepare production changes as instructions for the operator unless
  explicitly authorized to perform them.
