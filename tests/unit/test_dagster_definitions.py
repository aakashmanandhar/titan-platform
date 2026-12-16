def test_definitions_load():
    from titan_orchestration.definitions import defs

    repo = defs.get_repository_def()
    keys = {k.to_user_string() for k in repo.asset_graph.get_all_asset_keys()}
    assert "bronze_off_protein_powders" in keys
    assert defs.resolve_job_def("titan_full_refresh") is not None


def test_dbt_models_are_downstream_of_bronze():
    from dagster import AssetKey
    from titan_orchestration.definitions import defs

    graph = defs.get_repository_def().asset_graph
    checked = AssetKey(["silver", "int_off_protein_powders_checked"])
    assert AssetKey(["bronze_off_protein_powders"]) in graph.get(checked).parent_keys
    assert checked in graph.get(AssetKey(["silver", "stg_off_protein_powders"])).parent_keys
