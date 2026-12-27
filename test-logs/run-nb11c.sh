cd /workspace/rose-game
for t in nia-check roster mobile; do
  echo "=== $t start $(date +%T)"
  node e2e/$t.mjs > test-logs/nb11c-$t.log 2>&1; rc=$?
  echo "=== $t exit $rc $(date +%T)"
done
echo SUITE_DONE
