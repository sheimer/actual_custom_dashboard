# Release and rollback

Complete the [host setup](deployment.md) first. If the updater itself
changes, review it and repeat its separate copy and installation steps.
Run one deployment at a time.

## WSL

Use Node 26 and a clean, reviewed commit. Run from the repository root.
Replace the SSH alias as needed.

```bash
npm ci
./scripts/prepare-release.sh --upload debugstube
```

Omit both upload arguments to only build locally. The script runs tests
and exports the application, fixtures, tests and npm manifests from HEAD.
The archive and checksum stay in `dist/`. Optional scp uploads just those
two files into the SSH user's home. No GitHub push is required.

## Host

Compare the uploaded archive's SHA256 with the value printed in WSL.
Use the printed commit ID in place of the example below. Record the
previous target for rollback (absent on first install).

```bash
id=25f1094
sha256sum "$HOME/actualdashboard-$id.tar.gz"
readlink /srv/actualdashboard/app
/srv/update_actualdashboard.sh "$id"
```

Run as the SSH user. The updater verifies the checksum and Git archive
ID, installs locked production dependencies on the host and runs isolated
tests before using sudo to install the release. It swaps the app symlink,
restarts the unit and checks the local page. An existing release directory
is reused unchanged. Keep those directories root-owned.

On first install continue with [Apache setup](deployment.md#apache-https-site).
After every update repeat [verification](deployment.md#verification).
The page check alone cannot confirm budget sync or authentication.

## Recovery

If activation fails the updater tries to reactivate the previous release
when available. Check the link, service and logs locally. Keep logs private.

```bash
readlink /srv/actualdashboard/app
systemctl is-active actualdashboard.service
sudo journalctl -u actualdashboard.service -n 40 --no-pager
```

For manual rollback run the same updater with the previous installed
ID and repeat verification. This changes only application code. Before
changing the SDK check data compatibility and back up the private data
directory with the dashboard stopped. Keep backups private. On a failed
first install stop the dashboard and correct the problem before retrying.
Leave Actual's service and data alone.
