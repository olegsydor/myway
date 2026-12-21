# CP6 · Production activation · 2026-12-21

Baseline — release 5180368, CP6 PREPARATION PASS and CP6 EDGE PASS.
The monitoring agent was inactive at this point. Preserve both files
under /etc/myway/cp6-edge in the CP5 recovery inventory. See EDGE.md.

Run bash activate-alloy.sh on the Mac from this directory. The server
prompts for sudo, then for a Grafana Cloud token limited to metrics:write
on humblebay3174. Paste only the token at the hidden prompt. Never paste
it in chat. The installer targets instance 3862895 and uses a root-only
/etc/myway-alloy/cloud.env, which must be excluded from source control.
A new token can be issued after a disaster. Revoke the previous one.
The drop-in 10-wal.conf allows writes only to the dedicated state directory
within the read-only system filesystem. The agent is enabled after local checks.
If an activation attempt fails, inspect the summary before another attempt.
Do not share raw logs, environment files or tokens.

After activation, check the last five minutes in Cloud Explore.
Expect up{instance="myway-prod"} for myway-host, myway-edge and myway-alloy.
Check root filesystem metrics, subroute request counters and labels.
Only activate backup rules after CP5 publishes its verified state.
