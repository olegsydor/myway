#!/bin/sh
set -eu

reject() {
    printf 'Caddy HSTS configuration: %s\n' "$1" >&2
    exit 78
}

case "${PUBLIC_ORIGIN-}" in
    https://localhost:18443)
        [ "${CADDY_TLS_DIRECTIVE-}" = 'tls internal' ] &&
            [ "${CADDY_WWW_SITE-}" = 'http://www.disabled.invalid' ] ||
            reject 'private origin requires internal TLS and the disabled www site'
        case "${MYWAY_HSTS_MAX_AGE-0}" in
            0) MYWAY_VALIDATED_HSTS_MAX_AGE=0 ;;
            *) reject 'private profile requires HSTS age 0' ;;
        esac
        ;;
    https://mywaygraph.com)
        [ -z "${CADDY_TLS_DIRECTIVE-}" ] ||
            reject 'public origin requires automatic public TLS'
        case "${CADDY_WWW_SITE-}" in
            http://www.disabled.invalid|www.mywaygraph.com) ;;
            *) reject 'public origin requires the disabled www site or www.mywaygraph.com' ;;
        esac
        case "${MYWAY_HSTS_MAX_AGE-}" in
            300|31536000) MYWAY_VALIDATED_HSTS_MAX_AGE=$MYWAY_HSTS_MAX_AGE ;;
            *) reject 'public profile requires explicit HSTS age 300 or 31536000' ;;
        esac
        ;;
    *) reject 'unsupported HTTPS origin' ;;
esac
export MYWAY_VALIDATED_HSTS_MAX_AGE

exec "$@"
