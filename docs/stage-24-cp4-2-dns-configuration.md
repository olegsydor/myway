# Stage 24 — CP4.2 · DNS Configuration

**Completed and accepted on 2026-12-01.** CP4.1 Security Preflight was complete
before this checkpoint. This report records the operator's acceptance results.

| Baseline | Value |
| --- | --- |
| Git HEAD | `b314eea4af16f2d6ac8fe0bb5ae58434137e0e55` |
| Active production release | `22a54260eba7b4a570be84b55bd1be7de52fa7a6` |
| Alembic head | `a24b01e4b901` |

## Domain configuration

Porkbun remains the registrar and DNS provider for `mywaygraph.com`. The four
existing authoritative nameservers were preserved. The default apex ALIAS
and wildcard CNAME pointing to `uixie.porkbun.com.` were removed.

| Name | Type | Target | TTL |
| --- | --- | --- | ---: |
| `mywaygraph.com.` | A | `116.203.245.189` | 600 |
| `www.mywaygraph.com.` | CNAME | `mywaygraph.com.` | 600 |

The canonical domain is `mywaygraph.com`. The `www` alias will redirect to the
canonical domain during CP4.3. Application deployment is IPv4-first. No AAAA
records were added.

## Authoritative and public resolver acceptance

The operator queried all four authoritative nameservers from Hetzner over IPv4.
Each returned `NOERROR`, the authoritative-answer flag (`aa`), the expected
record value and TTL 600 for both the apex A and the `www` CNAME.

| Authoritative nameserver | IPv4 address | Apex A | www CNAME |
| --- | --- | --- | --- |
| `maceio.ns.porkbun.com.` | `162.159.11.180` | PASS | PASS |
| `curitiba.ns.porkbun.com.` | `173.245.58.37` | PASS | PASS |
| `salvador.ns.porkbun.com.` | `162.159.10.150` | PASS | PASS |
| `fortaleza.ns.porkbun.com.` | `162.159.8.140` | PASS | PASS |

**IPv4 authoritative acceptance was 8/8 PASS.** All four nameservers also
returned the correct `www` CNAME over IPv6, for **4/4 PASS**. Those IPv6 queries
verified DNS transport to the nameservers. Public IPv6 application reachability
remains outside this acceptance.

| Public resolver | Address | Apex IPv4 | www IPv4 |
| --- | --- | --- | --- |
| Google | `8.8.8.8` | PASS | PASS |
| Cloudflare | `1.1.1.1` | PASS | PASS |
| Quad9 | `9.9.9.9` | PASS | PASS |

**Public resolver acceptance was 6/6 PASS.** Each resolver returned
`116.203.245.189` for both names.

## Additional DNS and email checks

- An authoritative `NXDOMAIN` response confirmed removal of wildcard routing.
- The tested lookups showed no apex AAAA record, no IPv6 application address
  for `www` and no CAA records.
- Both existing `_acme-challenge` TXT records were preserved. Their origin and
  lifecycle were outside this checkpoint. Keep both records in place.

**Email DNS preservation was 10/10 PASS.** The operator verified the two
Porkbun MX forwarding records, SPF, Brevo domain verification TXT, DMARC, two
Brevo DKIM CNAMEs and the branding CNAMEs for `send`, `img.send` and `r.send`.
Email delivery will be retested after public HTTPS activation.

## Local DNS resolution anomaly

During acceptance, the Mac's default resolver returned `193.93.216.89` for
`salvador.ns.porkbun.com.`. Queries to that address with recursion disabled
returned `REFUSED` without `aa`. Google, Cloudflare, Quad9 and the resolver
on Hetzner returned `162.159.10.150`. A direct TCP DNS query from the Mac to
`162.159.10.150` returned the correct authoritative `www` CNAME with
`NOERROR` and `aa`. All four nameservers subsequently passed independent
IPv4 and IPv6 checks from Hetzner.

This is a non-blocking local DNS resolution anomaly. The exact cause remains
unknown. The successful independent checks support acceptance of the Porkbun
zone. The Mac network configuration remained unchanged.

## Production state and next checkpoint

The application remains in its private deployment profile on the release and
Alembic revision listed above. Registration and public application access
remain disabled. No application deployment occurred. PostgreSQL, Alembic,
Docker images, Caddy configuration, the production environment, the Hetzner
firewall and Brevo configuration remained unchanged.

**Next checkpoint: CP4.3 Public HTTPS.** Public TLS certificate issuance,
public port bindings, HTTPS redirects and external application reachability
require separate acceptance.
