def test_definitions_load():
    from titan_orchestration.definitions import defs

    repo = defs.get_repository_def()
    keys = {k.to_user_string() for k in repo.asset_graph.get_all_asset_keys()}
    assert "bronze_off_protein_powders" in keys
    assert defs.get_job_def("ingest_bronze") is not None
