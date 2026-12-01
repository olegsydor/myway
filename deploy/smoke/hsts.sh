# Run before any smoke services start. Rejections exercise the image's default CMD.
reject_hsts() {
    reason=$1
    shift
    status=0
    output=$(docker run --rm --network none "$@" "myway/edge:$project" 2>&1) || status=$?
    if [ "$status" -ne 78 ] || [ "$output" != "Caddy HSTS configuration: $reason" ]; then
        printf 'Unexpected Caddy validation result (%s): %s\n' "$status" "$output" >&2
        return 1
    fi
    printf 'HSTS rejected: %s\n' "$*"
}

private_origin=https://localhost:18443
public_origin=https://mywaygraph.com
disabled_www=http://www.disabled.invalid

for age in 300 31536000 -1 1 '' ' 0' '0 ' '00' 'max-age=0' arbitrary '0; preload' '31536000; includeSubDomains; preload'; do
    reject_hsts 'private profile requires HSTS age 0' \
        -e PUBLIC_ORIGIN="$private_origin" -e 'CADDY_TLS_DIRECTIVE=tls internal' \
        -e CADDY_WWW_SITE="$disabled_www" -e MYWAY_HSTS_MAX_AGE="$age"
done
reject_hsts 'public profile requires explicit HSTS age 300 or 31536000' \
    -e PUBLIC_ORIGIN="$public_origin" -e CADDY_WWW_SITE=www.mywaygraph.com
for age in 0 -1 1 '' ' 300' '300 ' '0300' 'max-age=300' arbitrary '300; includeSubDomains' '31536000; preload'; do
    reject_hsts 'public profile requires explicit HSTS age 300 or 31536000' \
        -e PUBLIC_ORIGIN="$public_origin" -e CADDY_WWW_SITE=www.mywaygraph.com \
        -e MYWAY_HSTS_MAX_AGE="$age"
done
reject_hsts 'private origin requires internal TLS and the disabled www site' \
    -e PUBLIC_ORIGIN="$private_origin" -e CADDY_WWW_SITE="$disabled_www" -e MYWAY_HSTS_MAX_AGE=0
reject_hsts 'private origin requires internal TLS and the disabled www site' \
    -e PUBLIC_ORIGIN="$private_origin" -e 'CADDY_TLS_DIRECTIVE=tls internal' \
    -e CADDY_WWW_SITE=www.mywaygraph.com -e MYWAY_HSTS_MAX_AGE=0
reject_hsts 'public origin requires automatic public TLS' \
    -e PUBLIC_ORIGIN="$public_origin" -e 'CADDY_TLS_DIRECTIVE=tls internal' \
    -e CADDY_WWW_SITE=www.mywaygraph.com -e MYWAY_HSTS_MAX_AGE=300
reject_hsts 'public origin requires the disabled www site or www.mywaygraph.com' \
    -e PUBLIC_ORIGIN="$public_origin" -e CADDY_WWW_SITE=https://foreign.invalid -e MYWAY_HSTS_MAX_AGE=300
for invalid_origin in '' https://localhost https://localhost:443 http://mywaygraph.com https://mywaygraph.com/; do
    reject_hsts 'unsupported HTTPS origin' -e PUBLIC_ORIGIN="$invalid_origin" -e MYWAY_HSTS_MAX_AGE=300
done

# The raw image receives no HSTS environment variable in the first probe.
check_private_age() {
    docker run --rm --network none -e PUBLIC_ORIGIN="$private_origin" \
        -e 'CADDY_TLS_DIRECTIVE=tls internal' -e CADDY_WWW_SITE="$disabled_www" \
        -e MYWAY_VALIDATED_HSTS_MAX_AGE=31536000 "$@" "myway/edge:$project" \
        caddy adapt --config /etc/caddy/Caddyfile
}
for age in omitted 0; do
    if [ "$age" = omitted ]; then
        adapted=$(check_private_age)
    else
        adapted=$(check_private_age -e MYWAY_HSTS_MAX_AGE=0)
    fi
    printf '%s\n' "$adapted" | python3 -c '
import json, re, sys
values = re.findall(r"max-age=[^\"]+", json.dumps(json.load(sys.stdin)))
assert values and set(values) == {"max-age=0"}, values
'
    printf 'Private HSTS %s: max-age=0\n' "$age"
done
