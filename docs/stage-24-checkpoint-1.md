# Stage 24 — Checkpoint 1: Server Provisioning & Security

**Status:** Technical acceptance completed 2026-11-25; documentation prepared 2026-11-27.<br>
**Application baseline:** `f7c54eb95d29c8e7928a64a3783e27f6bab7cdc0` (Stage 23).

## Infrastructure

Hetzner Cloud CPX22, Nuremberg (NBG1), hostname `PROVISIONED_HOSTNAME`, x86-64 KVM, 2 vCPU, 4 GB RAM, 80 GB nominal disk, public IPv4/IPv6 and provider backups enabled according to provisioning configuration. Quoted monthly cost USD 28.19 before tax; not a guarantee of future billing. Ubuntu 24.04.5 LTS, kernel 6.8.0-151-generic. UTC, NTP synchronized. No distribution upgrade planned.

## Access and network security

- Cloud Firewall: TCP 22 restricted to administrator source IP; TCP 80/443 and ICMP allowed; outbound unrestricted. Confirm attachment and externally test both IP families before public launch.
- `DEPLOY_SUDO_USER` is a sudo user (provisioned UID). Root password locked. Independent ED25519 keys for Windows and MacBook; Mac alias `ssh DEPLOY_SSH_ALIAS`. Both access paths and sudo confirmed by operator. Windows access depends on work VPN routing.
- `/etc/ssh/sshd_config.d/00-myway-hardening.conf`: `PermitRootLogin no`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PubkeyAuthentication yes`, `PermitEmptyPasswords no`, `AuthenticationMethods publickey`, `AllowUsers DEPLOY_SUDO_USER`, `MaxAuthTries 3`, `LoginGraceTime 30`, `X11Forwarding no`. Config syntax and effective settings verified; fresh admin login and negative root/password tests accepted by operator.
- UFW intentionally inactive; Cloud Firewall is the network perimeter. No Docker remote API listener observed. Do not publish database or API ports.
- SSH host fingerprint independent verification still open. Keep provider console recovery access and securely stored keys.

## OS maintenance and resource policy

- OS updated and rebooted successfully. `systemctl --failed`: zero units.
- `/swapfile`: 2 GiB, mode 600 root:root, fstab entry, `vm.swappiness=10` in `/etc/sysctl.d/99-myway.conf`. Active swap confirmed; persistence after a subsequent reboot not independently tested.
- `unattended-upgrades`: daily package list and unattended updates, Ubuntu base/security and eligible ESM security origins; automatic reboot disabled. Both apt timers active; dry-run exit 0. Reboots and Docker upgrades controlled by administrator.
- Final measured RAM 3.7 GiB total, 465 MiB used, 3.3 GiB available; disk 75 GiB filesystem, 3.9 GiB used, 68 GiB available; swap unused. Only expected SSH, local DNS and DHCP sockets observed. Capacity under real load not yet measured.

## Container runtime

Docker official apt repository, Engine 29.10.1, API 1.57, Compose v5.8.0, Buildx v0.39.1, containerd v2.4.2, runc 1.5.3. Docker and containerd active/enabled. `hello-world` downloaded and ran successfully. Docker via sudo; no docker-group grant planned.

`/etc/docker/daemon.json`:

```json
{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"5"}}
```

New container inspection confirmed the policy; test container removed. No application containers or volumes deployed at acceptance.

## SMTP infrastructure — supplementary acceptance

Brevo Free, 2FA enabled, Porkbun domain `mywaygraph.com` authenticated and branded. Verified sender `MyWay <verified-sender@example.invalid>`. Shared IP. SMTP relay `smtp-relay.brevo.com:587`, STARTTLS, dedicated key named `DEDICATED_SMTP_KEY_LABEL`; credentials intentionally omitted. Key active, no configured expiry. DNS: apex TXT Brevo verification; CNAME `brevo1._domainkey`, `brevo2._domainkey`, `send`, `r.send`, `img.send`; TXT `_dmarc` with `p=none` and Brevo aggregate reporting. Exact values managed in Porkbun/Brevo, not duplicated here.

Operator executed standalone Python SMTP test on VPS: TLS 1.3, certificate chain verification reported OK, authenticated and message accepted; Gmail delivery confirmed 2026-11-25 with SPF, DKIM (`mywaygraph.com`) and DMARC all PASS. Test did not exercise MyWay application mail code. SMTP credentials were entered interactively, not persisted by test script. IP allowlisting was attempted; final enabled status and observed source address remain to be verified. DMARC enforcement escalation deferred until legitimate senders are inventoried.

## Remaining checks / handoff

No blocking issue for configuration development. Before inviting users: independent SSH host fingerprint verification; confirm SMTP allowlist enforcement; verify external ports over IPv4/IPv6; test backup recovery (provider and off-host database backups); confirm app-level email flows; confirm capacity and restart behavior. Website DNS/TLS, production deployment, monitoring and backup automation belong to later checkpoints. No server changes made while preparing this report. Evidence is operator-provided outputs and confirmations, not independent remote inspection.
