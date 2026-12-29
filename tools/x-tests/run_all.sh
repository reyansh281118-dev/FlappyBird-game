#!/bin/sh
# Runs every FB.X test script one after another (each needs headless Chrome via Playwright) and prints a summary.
# usage:  sh tools/x-tests/run_all.sh            (from the project root)
cd "$(dirname "$0")/../.." || exit 1
fail=0; port=8900
for t in t_a t_hub t_homes t_labs t_l10n t_save t_dev t_birds t_replay t_weather t_mp t_tour t_ai t_campaign t_campaign_feas t_studio t_mods t_a11y t_trainer t_profiles t_duel; do
  port=$((port + 1))
  if PORT=$port python3 "tools/x-tests/$t.py" > "/tmp/$t.log" 2>&1; then echo "PASS  $t"; else echo "FAIL  $t  (see /tmp/$t.log)"; fail=1; fi
done
[ $fail -eq 0 ] && echo "All test scripts passed." || echo "Some test scripts failed."
exit $fail
