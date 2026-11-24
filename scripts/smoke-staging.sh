#!/usr/bin/env sh
# Smoke test for a running stack (local or staging): api health, the 3D
# explorer endpoints, one companion turn, and the web assets it needs.
#   scripts/smoke-staging.sh                                # localhost
#   API=https://api.staging.example.com WEB=https://staging.example.com scripts/smoke-staging.sh
set -eu
API="${API:-http://localhost:8080}"
WEB="${WEB:-http://localhost:3000}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
fail=0
check() { # name, command
  if out="$(sh -c "$2" 2>&1)"; then echo "ok    $1"; else echo "FAIL  $1: $out"; fail=1; fi
}
PY=python3
python3 -c 1 >/dev/null 2>&1 || PY=python
json() { $PY -c "import sys,json;d=json.load(sys.stdin);$1"; }

check "api ready" "curl -sf '$API/readyz' | grep -q '\"status\":\"ready\"'"
CSRF="$(curl -sf -c "$JAR" -X POST "$API/api/v1/auth/guest" | json "print(d['csrf_token'])")"
check "guest session" "[ -n '$CSRF' ]"
check "explore profile (cities, real hotels, places)" \
  "curl -sf -b '$JAR' '$API/api/v1/explore/profile' | $PY -c \"import sys,json;d=json.load(sys.stdin);assert len(d['cities'])==3 and len(d['hotels'])>500 and len(d['pois'])>300\""
check "resolve: walk Quba ↔ Nabawi" \
  "curl -sf -b '$JAR' -H 'X-CSRF-Token: $CSRF' -H 'Content-Type: application/json' \
    -d '{\"locale\":\"en\",\"commands\":[{\"op\":\"route\",\"from\":\"nabawi\",\"to\":\"quba\",\"mode\":\"walk\"}]}' \
    '$API/api/v1/explore/resolve' | $PY -c \"import sys,json;d=json.load(sys.stdin);assert d['actions'][0]['distance_m']>2000\""
check "resolve: food near the Haram (estimated prices)" \
  "curl -sf -b '$JAR' -H 'X-CSRF-Token: $CSRF' -H 'Content-Type: application/json' \
    -d '{\"locale\":\"en\",\"commands\":[{\"op\":\"food\",\"city\":\"MAK\",\"radius_m\":1500}]}' \
    '$API/api/v1/explore/resolve' | $PY -c \"import sys,json;d=json.load(sys.stdin);assert d['actions'][0]['type']=='pois' and d['actions'][0]['ids']\""
check "companion turn streams (model or rules)" \
  "curl -sfN -b '$JAR' -H 'X-CSRF-Token: $CSRF' -H 'Content-Type: application/json' \
    -d '{\"city\":\"MED\",\"locale\":\"en\",\"message\":\"how far is Quba on foot?\"}' \
    '$API/api/v1/explore/turn' | grep -q '\"type\":\"done\"'"
check "web /explore" "curl -sf -o /dev/null '$WEB/explore'"
for f in osm/mak.json osm/med.json osm/hjz.json media/uhud_path.json media/uhud_splat/lod-meta.json; do
  check "web asset /explore/$f" "curl -sf -o /dev/null '$WEB/explore/$f'"
done
[ "$fail" -eq 0 ] && echo "smoke: all good" || { echo "smoke: failures above"; exit 1; }
