# Code signing policy

## Current status

GRBL-Plotter Web is applying for the SignPath Foundation open-source code-signing program. **The application is pending.** The currently published `v0.1.0` portable EXE is unsigned; its SHA-256 is published on the release page.

Planned provider, subject to acceptance: **Free code signing provided by SignPath.io, certificate by SignPath Foundation**.

## Team roles

- Repository owner, committer, reviewer, and release-signing approver: [DanilSobolevsky](https://github.com/DanilSobolevsky).
- Changes proposed by other contributors must be reviewed by the repository owner before merging.
- Repository access requires two-factor authentication. SignPath access and every release-signing request will also require the available multifactor and manual-approval controls.

## Build and signing process

- Signed binaries must come from the public repository and its verifiable GitHub Actions build.
- Every release-signing request must be manually approved by the repository owner.
- Product metadata must identify the application as **GRBL Plotter** and use the same product version for all project binaries in a build.
- Upstream components retain their original publishers and licenses. The project must not use its signing identity to sign unrelated third-party binaries.
- No signing configuration or private credentials are stored in the public repository.

## Privacy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

Notes, fonts, projects, and CRM data are stored locally. Optional phone access starts a local-network server only when enabled by the user. Following external links, downloading repository files, or using an external donation service is a user-requested action governed by the corresponding service's privacy policy.
