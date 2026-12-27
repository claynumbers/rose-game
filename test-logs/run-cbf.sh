cd /workspace/rose-game
for t in chars-bf-check cloth-check roster mobile play romance-check lotus-check guard-check anim-health; do
  echo "=== $t start $(date +%T)"
  node e2e/$t.mjs > test-logs/cbf-$t.log 2>&1; rc=$?
  echo "=== $t exit $rc $(date +%T)"
done
node e2e/spike-check.mjs > test-logs/cbf-spike-check.log 2>&1
echo SUITE_DONE
