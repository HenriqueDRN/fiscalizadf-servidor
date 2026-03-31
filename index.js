const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
const PORT = process.env.PORT || 3001;

// Permite que qualquer origem acesse este servidor
app.use(cors());
app.use(express.json());

// URL base da API CKAN da CLDF
const CKAN_BASE = "https://dados.cl.df.gov.br";

// IDs dos datasets que nos interessam
const DATASETS = {
  verbas: "verbas-indenizatorias",
  deputados: "relacao-nominal-de-deputados-e-servidores",
  diarias: "https-www-cl-df-gov-br-web-portal-transparencia-diarias",
};

// Rota: listar todos os datasets disponíveis
app.get("/api/datasets", async (req, res) => {
  try {
    const response = await fetch(`${CKAN_BASE}/api/3/action/package_list`);
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar datasets", detalhe: err.message });
  }
});

// Rota: buscar detalhes e recursos de um dataset
app.get("/api/dataset/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const response = await fetch(`${CKAN_BASE}/api/3/action/package_show?id=${id}`);
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar dataset", detalhe: err.message });
  }
});

// Rota: buscar dados de um resource (tabela) via datastore
app.get("/api/dados/:resourceId", async (req, res) => {
  try {
    const { resourceId } = req.params;
    const limit = req.query.limit || 1000;
    const offset = req.query.offset || 0;
    const filtros = req.query.filtros || "";

    let url = `${CKAN_BASE}/api/3/action/datastore_search?resource_id=${resourceId}&limit=${limit}&offset=${offset}`;
    if (filtros) url += `&filters=${filtros}`;

    const response = await fetch(url);
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar dados", detalhe: err.message });
  }
});

// Rota: dump completo em CSV de um resource
app.get("/api/csv/:resourceId", async (req, res) => {
  try {
    const { resourceId } = req.params;
    const url = `${CKAN_BASE}/datastore/dump/${resourceId}?format=csv&bom=true`;
    const response = await fetch(url);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    response.body.pipe(res);
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar CSV", detalhe: err.message });
  }
});

// Rota: verbas indenizatórias (atalho direto)
app.get("/api/verbas", async (req, res) => {
  try {
    // Primeiro busca os resource IDs do dataset
    const metaRes = await fetch(`${CKAN_BASE}/api/3/action/package_show?id=${DATASETS.verbas}`);
    const meta = await metaRes.json();
    const resources = meta?.result?.resources || [];

    // Pega o primeiro resource com datastore disponível
    const resource = resources.find(r => r.datastore_active) || resources[0];
    if (!resource) throw new Error("Nenhum resource encontrado");

    const dadosRes = await fetch(
      `${CKAN_BASE}/api/3/action/datastore_search?resource_id=${resource.id}&limit=5000`
    );
    const dados = await dadosRes.json();
    res.json({
      resource_id: resource.id,
      nome_arquivo: resource.name,
      total: dados?.result?.total,
      registros: dados?.result?.records,
      campos: dados?.result?.fields,
    });
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar verbas", detalhe: err.message });
  }
});

// Rota: deputados
app.get("/api/deputados", async (req, res) => {
  try {
    const metaRes = await fetch(`${CKAN_BASE}/api/3/action/package_show?id=${DATASETS.deputados}`);
    const meta = await metaRes.json();
    const resources = meta?.result?.resources || [];
    const resource = resources.find(r => r.datastore_active) || resources[0];
    if (!resource) throw new Error("Nenhum resource encontrado");

    const dadosRes = await fetch(
      `${CKAN_BASE}/api/3/action/datastore_search?resource_id=${resource.id}&limit=200`
    );
    const dados = await dadosRes.json();
    res.json({
      resource_id: resource.id,
      total: dados?.result?.total,
      registros: dados?.result?.records,
      campos: dados?.result?.fields,
    });
  } catch (err) {
    res.status(500).json({ error: "Erro ao buscar deputados", detalhe: err.message });
  }
});

// Rota de health check (para o Render saber que o servidor está vivo)
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    servico: "FiscalizaDF - Proxy API",
    fonte: "Dados Abertos CLDF",
    rotas: ["/api/verbas", "/api/deputados", "/api/datasets", "/api/dataset/:id", "/api/dados/:resourceId", "/api/csv/:resourceId"],
  });
});

app.listen(PORT, () => {
  console.log(`FiscalizaDF servidor rodando na porta ${PORT}`);
});
