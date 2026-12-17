"""Small, pure helpers in the snapshot export."""

from titan_ml.export import image_key


def test_image_key_keeps_the_path_between_base_and_size():
    url = "https://images.openfoodfacts.org/images/products/560/038/089/5484/front_fr.4.400.jpg"
    assert image_key(url) == "560/038/089/5484/front_fr.4"


def test_image_key_rejects_other_hosts_and_missing_values():
    assert image_key(None) is None
    assert image_key("") is None
    assert image_key("https://example.com/images/products/1/front.400.jpg") is None
