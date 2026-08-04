"""Tabelas de códigos NBS (Nomenclatura Brasileira de Serviços) e LC 116/2003.

NBS: carregada do arquivo oficial MDIC (NBSa 2.0) — /app/backend/nbs_official.csv
LC 116: lista curada dos códigos mais utilizados.
"""
import csv
from pathlib import Path

_HERE = Path(__file__).parent


def _load_nbs():
    csv_path = _HERE / "nbs_official.csv"
    items = []
    if not csv_path.exists():
        return items
    try:
        with open(csv_path, "r", encoding="latin-1") as f:
            reader = csv.reader(f, delimiter=";")
            next(reader, None)  # header
            for row in reader:
                if len(row) < 2:
                    continue
                codigo = (row[0] or "").strip()
                descricao = (row[1] or "").strip()
                if not codigo or not descricao:
                    continue
                items.append((codigo, descricao))
    except Exception:
        pass
    return items


NBS = _load_nbs()

LC116 = [
    ("01.01", "Análise e desenvolvimento de sistemas"),
    ("01.02", "Programação"),
    ("01.03", "Processamento, armazenamento ou hospedagem de dados"),
    ("01.04", "Elaboração de programas de computadores"),
    ("01.05", "Licenciamento ou cessão de direito de uso de programas de computação"),
    ("01.06", "Assessoria e consultoria em informática"),
    ("01.07", "Suporte técnico em informática"),
    ("01.08", "Planejamento, confecção, manutenção e atualização de páginas eletrônicas"),
    ("01.09", "Disponibilização de conteúdos de áudio, vídeo, imagem e texto (streaming)"),
    ("02.01", "Serviços de pesquisas e desenvolvimento de qualquer natureza"),
    ("10.01", "Agenciamento, corretagem ou intermediação de câmbio, seguros, cartões, planos de previdência"),
    ("10.02", "Agenciamento, corretagem ou intermediação de títulos"),
    ("10.05", "Agenciamento, corretagem ou intermediação de bens móveis ou imóveis"),
    ("10.09", "Representação de qualquer natureza, inclusive comercial"),
    ("10.10", "Distribuição de bens de terceiros"),
    ("14.01", "Lubrificação, limpeza, lustração, revisão, carga, recarga, conserto, restauração, blindagem, manutenção e conservação de máquinas, veículos, aparelhos, equipamentos, motores, elevadores"),
    ("17.01", "Assessoria ou consultoria de qualquer natureza"),
    ("17.06", "Propaganda e publicidade, planejamento de campanhas ou sistemas de publicidade"),
    ("17.10", "Planejamento, organização e administração de feiras, exposições, congressos"),
    ("17.11", "Organização de festas e recepções; bufê"),
    ("17.19", "Contabilidade, inclusive serviços técnicos e auxiliares"),
    ("17.20", "Consultoria e assessoria econômica ou financeira"),
    ("17.22", "Cobrança em geral"),
    ("21.01", "Serviços de registros públicos, cartorários e notariais"),
]

# NBS antigo (hardcoded) removido — agora carregado dinamicamente do CSV oficial via _load_nbs().
_NBS_LEGACY_UNUSED = [
    ("1.0101.10.00", "Serviços de hospedagem de dados eletrônicos"),
    ("1.0102.10.00", "Serviços de processamento eletrônico de dados"),
    ("1.0201.10.00", "Serviços de intermediação de negócios em geral (marketplace)"),
    ("1.0201.20.00", "Serviços de agenciamento e representação comercial"),
    ("1.0301.10.00", "Serviços de licenciamento de uso de software (SaaS)"),
    ("1.0302.10.00", "Serviços de desenvolvimento de software sob encomenda"),
    ("1.0501.10.00", "Serviços de publicidade e propaganda"),
    ("1.0502.10.00", "Serviços de marketing digital"),
    ("1.0601.10.00", "Serviços de consultoria em gestão empresarial"),
    ("1.0602.10.00", "Serviços de consultoria em tecnologia da informação"),
    ("1.0603.10.00", "Serviços de assessoria e consultoria contábil"),
    ("1.0701.10.00", "Serviços de suporte técnico em informática"),
    ("1.0801.10.00", "Serviços de streaming (áudio, vídeo, texto)"),
    ("1.0901.10.00", "Serviços de manutenção e reparo em equipamentos de informática"),
    ("1.1001.10.00", "Serviços de treinamento e capacitação profissional"),
    ("1.1101.10.00", "Serviços de design gráfico e digital"),
    ("1.1201.10.00", "Serviços de tradução e interpretação"),
    ("1.1301.10.00", "Serviços de fotografia e vídeo profissional"),
    ("1.1401.10.00", "Serviços de cobrança"),
    ("1.1501.10.00", "Serviços de organização de eventos"),
]


def search(items, q: str, limit: int = 20):
    import unicodedata
    def _strip(s):
        return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()
    q = _strip((q or "").strip())
    if not q:
        return [{"codigo": c, "descricao": d} for c, d in items[:limit]]
    hits = []
    for c, d in items:
        if q in _strip(c) or q in _strip(d):
            hits.append({"codigo": c, "descricao": d})
        if len(hits) >= limit:
            break
    return hits
