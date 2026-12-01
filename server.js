
const express = require("express");
const Parser = require("rss-parser");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const parser = new Parser({
  timeout: 20000,
  headers: {
    "User-Agent": "Tolico/1.0"
  }
});

app.use(express.json());

const fontes = {
  vaticannews: {
    nome: "Vatican News",
    url: "https://www.vaticannews.va/pt.rss.xml"
  },
  cnbb: {
    nome: "CNBB",
    url: "https://www.cnbb.org.br/feed/"
  }
};

// Cache simples do calendário: evita repetir consultas no mesmo dia.
const cacheCalendario = new Map();

// -------------------------------------
// ROTA: TESTE DO SERVIDOR
// -------------------------------------

app.get("/api/health", (req, res) => {
  res.json({
    sucesso: true,
    servidor: "Tólico",
    status: "online"
  });
});

// -------------------------------------
// ROTA: NOTÍCIAS RSS
// -------------------------------------

app.get("/api/noticias/:fonte", async (req, res) => {
  try {
    const nomeFonte = req.params.fonte.toLowerCase();
    const fonte = fontes[nomeFonte];

    if (!fonte) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Fonte de notícias não encontrada."
      });
    }

    const feed = await parser.parseURL(fonte.url);

    const noticias = (feed.items || []).slice(0, 18).map(item => ({
      titulo: item.title || "Sem título",
      link: item.link || "",
      descricao: item.contentSnippet || item.content || "",
      data: item.isoDate || item.pubDate || "",
      imagem:
        item.enclosure?.url ||
        item["media:content"]?.url ||
        ""
    }));

    res.json({
      sucesso: true,
      fonte: fonte.nome,
      noticias
    });
  } catch (error) {
    console.error("Erro no RSS:", error.message);

    res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar as notícias."
    });
  }
});

// -------------------------------------
// ROTA: EVANGELHO DO DIA
// Usa somente a API litúrgica
// -------------------------------------

app.get("/api/evangelho", async (req, res) => {
  try {
    const resposta = await fetch(
      "https://liturgia.up.railway.app/v2/",
      {
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!resposta.ok) {
      throw new Error(
        `API litúrgica respondeu com status ${resposta.status}`
      );
    }

    const dados = await resposta.json();
    const evangelho = dados.leituras?.evangelho?.[0];

    if (!evangelho || !evangelho.texto) {
      throw new Error("O texto do Evangelho não foi encontrado na resposta.");
    }

    res.json({
      sucesso: true,
      data: dados.data || "",
      liturgia: dados.liturgia || "",
      cor: dados.cor || "",
      referencia: evangelho.referencia || "",
      titulo: evangelho.titulo || "Evangelho do dia",
      texto: evangelho.texto,
      fonte: "Liturgia Diária — API comunitária"
    });

  } catch (error) {
    console.error("Erro no Evangelho:", error.message);

    res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar o Evangelho do dia.",
      detalhe: error.message
    });
  }
});

// -------------------------------------
// ROTA: CALENDÁRIO LITÚRGICO
// Recebe ?mes=12&ano=2026
// -------------------------------------

app.get("/api/calendario", async (req, res) => {
  try {
    const mes = Number(req.query.mes);
    const ano = Number(req.query.ano);

    if (
      !Number.isInteger(mes) ||
      !Number.isInteger(ano) ||
      mes < 1 ||
      mes > 12 ||
      ano < 2020 ||
      ano > 2100
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Mês ou ano inválido."
      });
    }

    const chaveCache = `${ano}-${mes}`;

    if (cacheCalendario.has(chaveCache)) {
      return res.json(cacheCalendario.get(chaveCache));
    }

    const quantidadeDias = new Date(ano, mes, 0).getDate();
    const dias = [];

    // Faz no máximo cinco consultas simultâneas.
    for (let inicio = 1; inicio <= quantidadeDias; inicio += 5) {
      const lote = [];

      for (
        let dia = inicio;
        dia < inicio + 5 && dia <= quantidadeDias;
        dia++
      ) {
        lote.push(dia);
      }

      const resultados = await Promise.all(
        lote.map(async dia => {
          try {
            const url =
              `https://liturgia.up.railway.app/v2/?dia=${dia}&mes=${mes}&ano=${ano}`;

            const resposta = await fetch(url, {
              signal: AbortSignal.timeout(15000)
            });

            if (!resposta.ok) {
              throw new Error(`Status ${resposta.status}`);
            }

            const dados = await resposta.json();

            return {
              dia,
              disponivel: true,
              data: dados.data || "",
              liturgia: dados.liturgia || "",
              cor: dados.cor || ""
            };
          } catch (error) {
            console.error(
              `Erro no calendário em ${dia}/${mes}/${ano}:`,
              error.message
            );

            return {
              dia,
              disponivel: false,
              data: "",
              liturgia: "",
              cor: ""
            };
          }
        })
      );

      dias.push(...resultados);
    }

    const resultado = {
      sucesso: true,
      mes,
      ano,
      dias,
      fonte: "Liturgia Diária — API comunitária"
    };

    cacheCalendario.set(chaveCache, resultado);

    res.json(resultado);

  } catch (error) {
    console.error("Erro no calendário:", error.message);

    res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar o calendário."
    });
  }
});

// -------------------------------------
// PROTEÇÃO DE ARQUIVOS INTERNOS
// -------------------------------------

app.use((req, res, next) => {
  const arquivo = path.basename(req.path).toLowerCase();

  if (
    arquivo === "server.js" ||
    arquivo === "package.json" ||
    arquivo === "package-lock.json"
  ) {
    return res.sendStatus(404);
  }

  next();
});

// -------------------------------------
// ARQUIVOS DO SITE NA RAIZ DO PROJETO
// -------------------------------------

app.use(express.static(__dirname, {
  index: false,
  dotfiles: "ignore"
}));

// -------------------------------------
// API NÃO ENCONTRADA
// -------------------------------------

app.use("/api", (req, res) => {
  res.status(404).json({
    sucesso: false,
    mensagem: "Rota de API não encontrada."
  });
});

// -------------------------------------
// PÁGINA PRINCIPAL
// -------------------------------------

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// -------------------------------------
// INICIAR SERVIDOR
// -------------------------------------

app.listen(PORT, () => {
  console.log(`Tólico rodando na porta ${PORT}`);
});
