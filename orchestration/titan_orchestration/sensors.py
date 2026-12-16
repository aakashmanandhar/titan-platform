"""Run-failure sensor wiring the self-healing agent into Dagster."""

import os
import sys

from dagster import (
    DagsterEventType,
    RunFailureSensorContext,
    RunRequest,
    run_failure_sensor,
)

from .config import REPO_ROOT

sys.path.insert(0, str(REPO_ROOT / "agents"))

from titan_agents import triage  # noqa: E402

MAX_AUTO_RETRIES = 2


@run_failure_sensor(name="self_healing_triage", minimum_interval_seconds=60)
def self_healing_triage(context: RunFailureSensorContext):
    run = context.dagster_run
    failures = context.instance.all_logs(run.run_id, of_type=DagsterEventType.STEP_FAILURE)
    steps = sorted({e.step_key for e in failures if e.step_key}) or ["run"]
    errors = "\n".join(
        (e.dagster_event.step_failure_data.error.to_string() if e.dagster_event.step_failure_data.error else "")
        for e in failures if e.dagster_event and e.dagster_event.step_failure_data
    ) or (context.failure_event.message or "")

    diagnosis = triage.diagnose(steps, errors)
    context.log.info(f"triage: {triage.to_dict(diagnosis)}")

    retries = int(run.tags.get("titan/retry", "0"))
    if diagnosis.action == "retry" and retries < MAX_AUTO_RETRIES:
        return RunRequest(
            run_key=f"{run.run_id}-retry-{retries + 1}",
            job_name=run.job_name,
            tags={"titan/retry": str(retries + 1), "titan/retry_of": run.run_id},
        )

    base_url = os.getenv("DAGSTER_UI_URL")
    url = triage.open_or_update_issue(diagnosis, run.run_id, f"{base_url}/runs/{run.run_id}" if base_url else None,
                                      errors)
    context.log.info(f"issue: {url or 'GITHUB_ISSUES_TOKEN not set; logged only'}")
