#!/bin/bash
# Run on the operator's Mac. No private plaintext or recovery passphrase goes to HP.
set -euo pipefail
umask 077
base="$HOME/MyWay-Operations/stage-24/cp5/cp5.3"
id=myway-backup-key-001
key="$base/$id"
tool=age-v1.4.0-linux-amd64.tar.gz
pin=63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd
image=ubuntu@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
repo=$(cd "$(dirname "$0")/.." && pwd)
mode=${1:-write}
case "$mode" in write|verify|kit) ;; *) echo "Expected write, verify or kit"; exit 2;; esac
cd "$base"
scratch=$base
if [[ "$mode" = kit ]]; then scratch=/tmp; fi
temp=$(mktemp -d "$scratch/usb-check.XXXXXXXX")
sock=$(mktemp -d /tmp/cp5-ssh.XXXXXXXX)
opts=(-o StrictHostKeyChecking=yes -o ControlPath="$sock/socket")
remote=
cleanup() {
    if [[ -n "$remote" ]]; then
        ssh "${opts[@]}" hp "rm -rf -- $remote" || echo "HP cleanup incomplete: $remote" >&2
    fi
    ssh "${opts[@]}" -O exit hp >/dev/null 2>&1 || :
    rm -rf -- "$temp" "$sock"
}
trap cleanup EXIT
if [[ "$mode" != kit ]]; then docker image inspect "$image" >/dev/null; fi
hash() { shasum -a 256 < "$1" | cut -d" " -f1; }
[[ -s "$key/recipient.txt" && -s "$key/challenge.bin" ]]
if [[ "$mode" = write ]]; then
    [[ "$(hash "tools/$tool")" = "$pin" ]]
    mkdir "$temp/source"
    cp "tools/$tool" "$key/identity.age" "$key/recipient.txt" "$key/challenge.age" "$key/challenge.bin" "$temp/source/"
    (
        cd "$temp/source"
        for a in identity.age challenge.age; do
            [[ "$(head -n 1 "$a")" = age-encryption.org/v1 ]]
        done
        grep -Eq "^age1[0-9a-z]{58}$" recipient.txt
        [[ $(wc -c < challenge.bin) -eq 4096 ]]
        cat > README.txt <<'EOF'
My Way / myway-backup-key-001 / offline identity A
Keep disconnected. Only open the identity on an isolated trusted machine.
Obtain passphrase A from its separate physical storage. Never enter it on HP.
Use verified age 1.4.0 for Linux amd64. Check the archive against the
independently retained SHA-256 from CP5.3.2. Never trust USB tools alone.
In a private memory-backed directory with umask 077:
age -d -o identity identity.age
age-keygen -y identity > derived.pub
cmp derived.pub recipient.txt
age -d -i identity -o recovered.bin challenge.age
cmp recovered.bin challenge.bin
Check against independent public records too. Destroy temporary workspace.
This is the key component only. Obtain B2 Reader access and restore instructions separately.
EOF
        shasum -a 256 "$tool" identity.age recipient.txt challenge.age challenge.bin README.txt > SHA256SUMS
    )
fi
if [[ "$mode" = kit ]]; then
    src="$base/../cp5.4-reader-01/reader.json.age"
    [[ "$(hash "$src")" = e3c4c963eec7edb7f853f0c2afca5f54b4f50035a315d3760cef9c660dabec44 ]]
    [[ "$(hash "$key/recipient.txt")" = d201cc2c2926cf4062ba61ef40b7f899220d8485d04a928bd8e0feefabfd416a ]]
    mkdir "$temp/source"
    cp "$src" "$temp/source/reader.json.age"
    cp "$repo/docs/stage-24-cp5-operator.md" "$temp/source/OPERATOR.md"
    COPYFILE_DISABLE=1 tar -cf "$temp/source/restore-tools.tar" -C "$repo" \
        scripts/cp5_{drill,reader,backup,producers,b2_retention}.py scripts/cp5-drill-prep.sh \
        deploy/cp5-{functional.py,privileges.sql,drill.sql}
    (cd "$temp/source"; shasum -a 256 reader.json.age OPERATOR.md restore-tools.tar > SHA256SUMS)
    if [[ "${CP5_PREP_ONLY:-}" = 1 ]]; then
        (cd "$temp/source"; shasum -a 256 -c SHA256SUMS; tar -tf restore-tools.tar)
        exit 0
    fi
fi
ssh "${opts[@]}" -MNf hp
candidate=$(ssh "${opts[@]}" hp 'umask 077; mktemp -d /tmp/cp5usb.XXXXXXXX')
[[ "$candidate" =~ ^/tmp/cp5usb\.[a-zA-Z0-9]{8}$ ]]
remote="$candidate"
if [[ "$mode" != verify ]]; then
    scp "${opts[@]}" -q "$temp/source/"* "hp:$remote/"
fi

# No user-supplied device name. Match the prepared volume, reject ambiguous mounts.
hp_script=$(cat <<'HP'
set -euo pipefail
umask 077
mode=$1
stage=$2
dev=$(readlink -e /dev/disk/by-label/MYWAY_RK_A)
disk="/dev/$(lsblk -dnro PKNAME "$dev")"
lsblk -o NAME,TRAN,RM,SIZE,FSTYPE,LABEL,MOUNTPOINTS "$disk"
[[ "$(lsblk -dnro TRAN "$disk")" = usb ]]
[[ "$(lsblk -dnro RM "$disk")" = 1 ]]
[[ "$(lsblk -dnro SIZE "$disk")" = 984M ]]
[[ "$(lsblk -dnro FSTYPE "$dev")" = vfat ]]
[[ "$(lsblk -dnro LABEL "$dev")" = MYWAY_RK_A ]]
[[ "$(lsblk -nr -o NAME "$disk" | wc -l)" -eq 2 ]]
[[ -z "$(lsblk -nro MOUNTPOINTS "$disk" | tr -d "[:space:]")" ]] || { echo "USB already mounted"; exit 1; }
mnt=$(mktemp -d /tmp/cp5mount.XXXXXXXX)
cleanup_mount() {
    if mountpoint -q "$mnt"; then sudo umount "$mnt" || return 1; fi
    rmdir "$mnt"
}
trap cleanup_mount EXIT
access=ro
if [[ "$mode" = write || "$mode" = kit ]]; then access=rw; fi
sudo mount -t vfat -o "$access,nosuid,nodev,noexec,uid=$(id -u),gid=$(id -g),umask=077" "$dev" "$mnt"
dir="$mnt/MyWay-Recovery/myway-backup-key-001"
files=(age-v1.4.0-linux-amd64.tar.gz identity.age recipient.txt challenge.age challenge.bin README.txt SHA256SUMS)
if [[ "$mode" = kit || "$mode" = kitread ]]; then
    echo "d201cc2c2926cf4062ba61ef40b7f899220d8485d04a928bd8e0feefabfd416a  $dir/recipient.txt" | sha256sum -c -
    [[ -s "$dir/identity.age" ]]
    dir="$mnt/MyWay-Recovery/recovery-reader-01"
    files=(reader.json.age OPERATOR.md restore-tools.tar SHA256SUMS)
fi
if [[ "$mode" = write || "$mode" = kit ]]; then
    (cd "$stage"; sha256sum --check SHA256SUMS)
    if [[ -d "$dir" ]]; then
        for f in "${files[@]}"; do cmp "$stage/$f" "$dir/$f"; done
        echo "Existing identical copy preserved"
    else
        new="$dir.pending"
        mkdir "$new"
        for f in "${files[@]}"; do cp "$stage/$f" "$new/$f"; done
        for f in "${files[@]}"; do cmp "$stage/$f" "$new/$f"; done
        mv -T "$new" "$dir"
        sync -f "$mnt"
    fi
else
    for f in "${files[@]}"; do cp "$dir/$f" "$stage/$f"; done
fi
sudo umount "$mnt"
echo "USB unmounted"
HP
)
[[ "$hp_script" != *"'"* ]]
run_hp() {
    ssh "${opts[@]}" -t hp "bash -c '$hp_script' cp5 $1 $2"
}
if [[ "$mode" != verify ]]; then
    run_hp "$mode" "$remote"
    ssh "${opts[@]}" hp "rm -rf -- $remote"
    remote=
    if [[ "$mode" = write ]]; then rm -rf -- "$temp/source"; fi
    echo "USB WRITE PASS. Unplug USB A now, reconnect it, wait 10 seconds, then press Enter."
    read -r _ </dev/tty
    candidate=$(ssh "${opts[@]}" hp 'umask 077; mktemp -d /tmp/cp5usb.XXXXXXXX')
    [[ "$candidate" =~ ^/tmp/cp5usb\.[a-zA-Z0-9]{8}$ ]]
    remote="$candidate"
fi
mkdir "$temp/readback"
if [[ "$mode" = kit ]]; then
    run_hp kitread "$remote"
    for f in reader.json.age OPERATOR.md restore-tools.tar SHA256SUMS; do
        scp "${opts[@]}" -q "hp:$remote/$f" "$temp/readback/$f"
        cmp "$temp/source/$f" "$temp/readback/$f"
    done
    ssh "${opts[@]}" hp "rm -rf -- $remote"
    remote=
    date -u +%FT%TZ
    echo "USB A READER AND OPERATOR KIT READBACK PASS"
    exit 0
fi
run_hp verify "$remote"
for f in "$tool" identity.age recipient.txt challenge.age challenge.bin README.txt SHA256SUMS; do
    scp "${opts[@]}" -q "hp:$remote/$f" "$temp/readback/$f"
done
ssh "${opts[@]}" hp "rm -rf -- $remote"
remote=
cd "$temp/readback"
[[ "$(hash "$tool")" = "$pin" ]]
cmp recipient.txt "$key/recipient.txt"
cmp challenge.bin "$key/challenge.bin"
# Compare the manifest without following paths supplied by removable media.
shasum -a 256 "$tool" identity.age recipient.txt challenge.age challenge.bin README.txt > "$temp/computed"
cmp SHA256SUMS "$temp/computed"
echo "USB READBACK PASS. Enter passphrase A on Mac only."
docker run --rm -it --pull=never --platform linux/amd64 --network none --read-only \
  --cap-drop ALL --security-opt=no-new-privileges --log-driver none --ulimit core=0 \
  --user "$(id -u):$(id -g)" --tmpfs /work:rw,exec,nosuid,nodev,size=64m,mode=1777 \
  --mount "type=bind,src=$temp/readback,dst=/usb,readonly" "$image" bash -ceu '
    set -o pipefail
    umask 077
    mkdir /work/private
    cd /work/private
    tar -xzf /usb/age-v1.4.0-linux-amd64.tar.gz age/age age/age-keygen
    age/age -d -o identity /usb/identity.age
    test "$(age/age-keygen -y identity)" = "$(cat /usb/recipient.txt)"
    echo "Recipient PASS"
    age/age -d -i identity -o recovered /usb/challenge.age
    test "$(sha256sum < recovered)" = "$(sha256sum < /usb/challenge.bin)"
    echo "Challenge PASS"
'
cd "$base"
date -u +%FT%TZ
echo "===== USB A IDENTITY RECOVERY PASS ====="
