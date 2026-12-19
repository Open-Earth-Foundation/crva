import json

from crva_ai import adapter


def test_upload_of_matching_file_gets_the_local_result(
    client, crva_id, tmp_path, monkeypatch
):
    from tests.conftest import upload

    monkeypatch.setattr(adapter, "LOCAL", tmp_path)
    checked = adapter.extraction_for("plan.pdf")
    checked["lineage"]["ocrModel"] = "ocr-x"
    (tmp_path / "seattle.json").write_text(json.dumps(checked), encoding="utf-8")
    file = ("seattle_cap.pdf", b"%PDF-1.4", "application/pdf")
    run_id = upload(client, crva_id, file=file)["jobs"][0]["runId"]
    result = client.get(f"/extraction-runs/{run_id}/result").json()
    assert result["runId"] == run_id
    assert result["lineage"]["ocrModel"] == "ocr-x"
