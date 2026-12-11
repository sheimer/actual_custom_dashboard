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
