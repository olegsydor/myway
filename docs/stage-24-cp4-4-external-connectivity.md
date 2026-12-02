# Stage 24 — CP4.4 · External Connectivity

**Completed and technically accepted on 2026-12-02.** This report records the
operator's acceptance results. CP4.1 Security Preflight, CP4.2 DNS
Configuration and CP4.3 Public HTTPS were complete before this checkpoint.

| Baseline | Value |
| --- | --- |
| Git HEAD | `6e07fdea0ecce204807020423b723008ba8b0014` |
| Active production release | `22a54260eba7b4a570be84b55bd1be7de52fa7a6` |
| Expected Alembic head, unchanged by this checkpoint | `a24b01e4b901` |

## External TCP acceptance

The operator tested trusted IPv4 from a Mac on the home network, outside the
VPS and without an SSH tunnel. Untrusted IPv4 tests used the same Mac on an
independent mobile network whose external IPv4 address differed from the
trusted SSH allowlist address. Both IPv4 scenarios targeted `116.203.245.189`.
The operator confirmed working external IPv6 connectivity from the mobile
network before testing the VPS IPv6 address `2a01:4f8:c0c:c499::1`.

| TCP port | Trusted IPv4 | Untrusted IPv4 | External IPv6 |
| ---: | --- | --- | --- |
| 22 | Connected | Timed out | Timed out |
| 80 | Connected | Connected | Connection refused |
| 443 | Connected | Connected | Connection refused |
| 5432 | Timed out | Timed out | Timed out |
| 8000 | Timed out | Timed out | Timed out |
| 18080 | Timed out | Timed out | Timed out |
| 18443 | Timed out | Timed out | Timed out |
| **Acceptance** | **7/7 PASS** | **7/7 PASS** | **7/7 PASS** |

Direct IPv4 HTTP and HTTPS requests from the trusted network succeeded using
`curl --resolve`. HTTP returned `308` to the canonical HTTPS URL. HTTPS
passed standard TLS verification and returned a healthy production API
response. The mobile-network HTTPS health check also passed using normal
DNS resolution.

The IPv4 results are consistent with the intended cloud firewall rules.
IPv6 connection refusals on ports 80 and 443 are consistent with the
intentional IPv4-only application bindings. IPv6 timeouts on the other ports
are consistent with the configured firewall restrictions. The observed
outcomes leave the exact packet-filtering mechanism undetermined. IPv6
application access remained disabled.

**Combined acceptance was 21/21 PASS.** This confirms connectivity and
isolation for the tested TCP ports and network scenarios. An exhaustive
network security audit was outside scope.

## Workstation CA trust cleanup

The temporary Caddy root CA installed on the Mac during private production
acceptance was identified in Keychain Access.

- Common Name — `Caddy Local Authority - 2026 ECC Root`
- Serial — `F1ADA51046668EF13CC32EFFC40DC3C2`

The operator retrieved the public CA certificate again from Hetzner over SCP
because the original local copy was unavailable. Its serial matched the
Keychain entry. The operator confirmed completing the fingerprint comparison,
removing the certificate from the workstation, restarting the browser and
verifying public HTTPS. The internal CA and server-side certificate storage
were preserved for rollback.

## Diagnostic compatibility

The initial Netcat command used a timeout option unsupported in its execution
environment. The corrected trusted IPv4 tests succeeded on the Mac. The issue
was confined to the diagnostic command.

## Production state and closure

No application deployment or infrastructure configuration change was required.
Production remains on the existing release with public HTTPS, IPv4-only
application bindings, registration disabled and HSTS `max-age=300`.
Deferred backup, monitoring and operational readiness requirements remain
outstanding.

**CP4.4 External Connectivity is complete and accepted.** The next checkpoint
is **CP4.5 Functional Acceptance**.
