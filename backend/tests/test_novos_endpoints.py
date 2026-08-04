"""Tests for new endpoints: /consulta/cnpj, /codigos/nbs, /codigos/lc116
and regressions on /lotes."""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://nota-service-batch.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@shopeenfse.com"
DEMO_SENHA = "Demo@2026"


@pytest.fixture(scope="module")
def token():
    # Try login demo, else register
    r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "senha": DEMO_SENHA})
    if r.status_code == 200:
        return r.json()["token"]
    # register new random
    email = f"test_{uuid.uuid4().hex[:8]}@ex.com"
    r = requests.post(f"{API}/auth/register", json={"nome": "T", "email": email, "senha": "Abc@1234"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


# ============== /consulta/cnpj ==============
def test_cnpj_requires_auth():
    r = requests.get(f"{API}/consulta/cnpj/47960950000121")
    assert r.status_code == 401


def test_cnpj_invalido_400(auth_headers):
    r = requests.get(f"{API}/consulta/cnpj/123", headers=auth_headers)
    assert r.status_code == 400


def test_cnpj_magalu_valido(auth_headers):
    r = requests.get(f"{API}/consulta/cnpj/47960950000121", headers=auth_headers)
    # BrasilAPI/IBGE são externos: se 502 aceitamos como tratamento; sucesso preferido
    if r.status_code == 502:
        pytest.skip("BrasilAPI externa indisponível no momento")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["cnpj"] == "47960950000121"
    assert "MAGAZINE LUIZA" in (d["razao_social"] or "").upper()
    assert d["endereco_uf"] == "SP"
    assert d["endereco_logradouro"]
    # codigo_municipio pode ficar vazio se IBGE falhar
    assert d.get("codigo_municipio") in ("3516200", "") or d.get("codigo_municipio")


# ============== /codigos/nbs ==============
def test_nbs_requires_auth():
    r = requests.get(f"{API}/codigos/nbs")
    assert r.status_code == 401


def test_nbs_query_software(auth_headers):
    r = requests.get(f"{API}/codigos/nbs", params={"q": "software"}, headers=auth_headers)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list)
    assert len(items) >= 1
    assert all("software" in (it["codigo"] + " " + it["descricao"]).lower() for it in items)


def test_nbs_query_empty_returns_default(auth_headers):
    r = requests.get(f"{API}/codigos/nbs", params={"q": ""}, headers=auth_headers)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list)
    assert 1 <= len(items) <= 20
    assert "codigo" in items[0] and "descricao" in items[0]


# ============== /codigos/lc116 ==============
def test_lc116_requires_auth():
    r = requests.get(f"{API}/codigos/lc116")
    assert r.status_code == 401


def test_lc116_query_intermedia(auth_headers):
    r = requests.get(f"{API}/codigos/lc116", params={"q": "intermedia"}, headers=auth_headers)
    assert r.status_code == 200
    items = r.json()
    assert len(items) >= 1
    assert any("intermedia" in it["descricao"].lower() for it in items)


# ============== /lotes regression ==============
def test_lotes_requires_empresa_id(auth_headers):
    # body missing empresa_id
    r = requests.post(f"{API}/lotes", json={"notas": [], "nome_arquivo": "x"}, headers=auth_headers)
    # Should be 422 (pydantic) — regression check
    assert r.status_code in (400, 422)
