# CP5.3 · Operator key custody record

21 December 2026 · **ACTIVE** · Production restore tested.

| Public field | Value |
|---|---|
| Key ID | `myway-backup-key-001` |
| Created UTC | 2026-12-21T12:42:46Z |
| Profile | age v1.4.0 classic X25519 |
| Public recipient | `age16ar38saf4mvfzt22z98aee4823gz6ua6sykenn8j9mm8ecdw3e7q8cpaaj` |
| SHA-256 of recipient.txt including LF | `d201cc2c2926cf4062ba61ef40b7f899220d8485d04a928bd8e0feefabfd416a` |

Evidence comes from operator output. The local public recipient was read separately for this record. No private material is included.

- Generation and initial challenge passed. The age warning about future quantum exposure remains a documented risk of the selected profile.
- Bitwarden after sign-out and sign-in. The first decryption failed with incorrect passphrase. A whitespace-normalized ciphertext comparison matched. On retry the independent identity decryption, full recipient comparison and challenge SHA-256 all passed. No key replacement.
- USB A. FAT media write and readback test passed for 32 MiB. The operator ran cp5-usb-a.sh and reported recipient and challenge verification PASS at 2026-12-21T13:12:14Z. The recovery container received USB readback files on the same Mac. Physical disconnection was an operator step, not measured by the script. The result covers key recovery only.
- The operator confirmed separate physical custody of passphrase A and off-production custody of B2 administrative credentials. A second medium is optional.
- Independent Reader and production restore passed (07854ec58b7a59a5). The drill used the operator Mac copy of the encrypted identity. USB A identity recovery was tested separately. Track the Reader supplement separately from the identity.

## Offline supplement accepted · 2026-12-21 14:15:40 UTC

Operator output confirms MYWAY_RK_A, 984M FAT. Recipient matched on both
mounts. Encrypted reader.json.age, public OPERATOR.md and restore-tools.tar
passed checksum verification before installation and byte comparison against
the Mac source after the reconnect prompt. Final unmount confirmed. The
identity directory was preserved. Reader decryption was exercised in the
successful B2 drill using the same ciphertext on the Mac. Disconnect the
medium for offline storage. The kit contains a historical drill reference,
not an automatically updated inventory of future backups.
