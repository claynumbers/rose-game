cd /workspace/rose-game
for t in chars-bf-check cloth-check roster mobile play romance-check lotus-check guard-check; do
  echo "=== $t start $(date +%T)"
  node e2e/$t.mjs > test-logs/v3-$t.log 2>&1; rc=$?
  echo "=== $t exit $rc $(date +%T)"
done
echo SUITE_DONE
