from titan_agents import triage


def test_transient_errors_are_retried():
    d = triage.diagnose_rules(["bronze_usda_foods"], "requests.exceptions.ConnectionError: Read timed out")
    assert d.category == "transient_network" and d.action == "retry"


def test_failed_dbt_test_becomes_issue_with_stable_fingerprint():
    err1 = "Failure in test in_range_stg_off ... Got 12 results, configured to fail if != 0"
    err2 = "Failure in test in_range_stg_off ... Got 31 results, configured to fail if != 0"
    a = triage.diagnose_rules(["titan_dbt_assets"], err1)
    b = triage.diagnose_rules(["titan_dbt_assets"], err2)
    assert a.category == "data_quality" and a.action == "issue"
    assert a.fingerprint == b.fingerprint          # same failure, different counts -> one issue


def test_auth_failures_are_not_retried():
    d = triage.diagnose_rules(["bronze_off_prices"], "HTTPError: 401 Client Error: Unauthorized")
    assert d.category == "auth" and d.action == "issue"


def test_issue_body_embeds_fingerprint():
    d = triage.diagnose_rules(["x"], "KeyError: column proteins missing")
    body = triage.issue_body(d, "run123", None, "KeyError: column proteins missing")
    assert f"titan-fingerprint:{d.fingerprint}" in body and "schema_drift" in body
