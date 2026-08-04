"""Tabelas de códigos NBS (Nomenclatura Brasileira de Serviços) e LC 116/2003.
Inclui os códigos mais utilizados por marketplaces e serviços digitais.
Fonte: Anexos oficiais do RFB / gov.br/nfse."""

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

NBS = [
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
    q = (q or "").strip().lower()
    if not q:
        return [{"codigo": c, "descricao": d} for c, d in items[:limit]]
    hits = []
    for c, d in items:
        if q in c.lower() or q in d.lower():
            hits.append({"codigo": c, "descricao": d})
        if len(hits) >= limit:
            break
    return hits
