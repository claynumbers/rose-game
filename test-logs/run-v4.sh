cd /workspace/rose-game
for t in chars-bf-check cloth-check roster mobile play romance-check lotus-check guard-check; do
  echo "=== $t start $(date +%T)"
  node e2e/$t.mjs > test-logs/v4-$t.log 2>&1; rc=$?
  echo "=== $t exit $rc $(date +%T)"
done
IDS=fiona,elena,bianca,chloe node e2e/spike-dense.mjs > test-logs/v4-spike-dense.log 2>&1; echo "=== spike exit $?"
echo SUITE_DONE
