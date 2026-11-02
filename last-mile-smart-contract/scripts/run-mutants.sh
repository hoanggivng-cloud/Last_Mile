#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
#  Mutation testing cho contracts/DeliveryContract.sol.
#
#  Moi file test/mutants/*.diff gay mot loi co chu dich (M1-M6 pha lan luot
#  INV1-INV6, M7-M8 go bo guard moi cua v1.1). Script ap tung diff, chay
#  `forge test` (fuzz + invariant, cau hinh trong foundry.toml), ghi nhan
#  mutant bi BAT (killed: co test fail) hay SONG SOT (survived), roi hoan
#  nguyen contract truoc khi sang mutant ke tiep.
#
#  Chay tai thu muc last-mile-smart-contract/:
#    bash scripts/run-mutants.sh [thu_muc_ket_qua]
#  Mac dinh ghi ket qua vao results/mutants-v1.1/.
# ═══════════════════════════════════════════════════════════════
set -u

cd "$(dirname "$0")/.."

TARGET="contracts/DeliveryContract.sol"
MUTANT_DIR="test/mutants"
OUT_DIR="${1:-results/mutants-v1.1}"
FORGE="${FORGE:-$(command -v forge || echo "$HOME/.foundry/bin/forge")}"

mkdir -p "$OUT_DIR/logs"
BACKUP="$(mktemp)"
cp "$TARGET" "$BACKUP"
restore() { cp "$BACKUP" "$TARGET"; }
trap 'restore; rm -f "$BACKUP"' EXIT INT TERM

echo "== Kiem tra ban goc (phai pass truoc khi chay mutant) =="
if ! "$FORGE" test > "$OUT_DIR/logs/original.log" 2>&1; then
  echo "Ban goc FAIL - xem $OUT_DIR/logs/original.log" >&2
  exit 1
fi

SUMMARY="$OUT_DIR/summary.csv"
echo "mutant,result,failing_tests" > "$SUMMARY"
killed=0
total=0

for diff in "$MUTANT_DIR"/*.diff; do
  name="$(basename "$diff" .diff)"
  total=$((total + 1))
  restore
  if ! patch -p1 -s --forward < "$diff"; then
    echo "$name,APPLY_FAILED," >> "$SUMMARY"
    echo "[$name] khong ap duoc diff" >&2
    continue
  fi

  log="$OUT_DIR/logs/$name.log"
  if "$FORGE" test > "$log" 2>&1; then
    result="SURVIVED"
    failing=""
  else
    result="KILLED"
    killed=$((killed + 1))
    # Ten cac test fail lay tu muc "Failing tests:" cuoi log, vd: invariant_singleSettlement;testFuzz_...
    failing="$(sed -n '/^Failing tests:/,$p' "$log" | grep -oE '(invariant|test)[A-Za-z0-9_]*\(' \
      | tr -d '(' | sort -u | paste -sd ';' -)"
    if [ -z "$failing" ]; then failing="(loi bien dich/khac - xem log)"; fi
  fi
  echo "$name,$result,$failing" >> "$SUMMARY"
  printf '%-48s %-9s %s\n' "$name" "$result" "$failing"
done

restore
echo
echo "Mutation score: $killed/$total mutant bi bat. Ket qua: $SUMMARY"
