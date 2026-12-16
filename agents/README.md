# Self-healing pipeline agent

A Dagster run-failure sensor hands every failed run to `titan_agents.triage`:

1. Collect failed steps and error messages from the run's event log.
2. Classify: rules first (transient network, auth, schema drift, data quality, resources), then a
   Gemini structured diagnosis (root cause, fix, confidence) when a key is configured.
3. Act safely: transient failures are retried automatically (max 2); everything else opens or
   updates a GitHub issue, deduplicated by a fingerprint so repeated failures don't spam.

The agent never changes code or data itself. Humans review and approve every fix.
