
const express = require("express");
const Parser = require("rss-parser");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const parser = new Parser({
  timeout: 20000,
  headers: {
    "User-Agent": "TolicoCatholicNews/1.0"
  }
});

// ======================================
// FONTES RSS
// ======================================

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

// ======================================
// STATUS DO SERVIDOR
// ======================================

app.get("/api/health", (req, res) => {
  res.json({
    sucesso: true,
    servidor: "Tólico",
    status: "online"
  });
});

// ======================================
// NOTÍCIAS RSS
// ======================================

app.get("/api/noticias/:fonte", async (req, res) => {
  const chave = req.params.fonte;

  if (chave === "vaticano") {
    return res.status(501).json({
      sucesso: false,
      mensagem: "Feed oficial ainda não configurado. Consulte https://www.vatican.va/"
    });
  }

  const fonte = fontes[chave];

  if (!fonte) {
    return res.status(404).json({
      sucesso: false,
      mensagem: "Fonte não encontrada."
    });
  }

  try {
    const feed = await parser.parseURL(fonte.url);

    const noticias = (feed.items || []).slice(0, 18).map(item => ({
      titulo: item.title || "Sem título",
      link: item.link || item.guid || "",
      data: item.isoDate || item.pubDate || "",
      resumo: item.contentSnippet || item.summary || ""
    }));

    res.json({
      sucesso: true,
      fonte: fonte.nome,
      noticias
    });

  } catch (error) {
    console.error("Erro RSS:", error.message);

    res.status(502).json({
      sucesso: false,
      mensagem: `Não foi possível consultar ${fonte.nome}.`
    });
  }
});

// ======================================
// EVANGELHO DO DIA
// ======================================

app.get("/api/evangelho", async (req, res) => {
  try {
    const respostaLiturgia = await fetch(
      "https://liturgia.up.railway.app/v2/",
      { signal: AbortSignal.timeout(15000) }
    );

    if (!respostaLiturgia.ok) {
      throw new Error("Falha ao consultar a liturgia diária.");
    }

    const liturgia = await respostaLiturgia.json();
    const evangelhos = liturgia.leituras?.evangelho;

    if (!Array.isArray(evangelhos) || evangelhos.length === 0) {
      throw new Error("Evangelho não encontrado.");
    }

    const leitura = evangelhos[0];
    const referencia = leitura.referencia || "";

    const match = referencia.match(
      /^(Mt|Mc|Lc|Jo)\s+(\d+),\s*(\d+)(?:\s*[-–]\s*(?:(\d+),\s*)?(\d+))?/i
    );

    if (!match) {
      throw new Error("Referência não reconhecida: " + referencia);
    }

    const livros = {
      Mt: "matthew",
      Mc: "mark",
      Lc: "luke",
      Jo: "john"
    };

    const livro = livros[match[1]];
    const capituloInicial = Number(match[2]);
    const versiculoInicial = Number(match[3]);
    const capituloFinal = match[4]
      ? Number(match[4])
      : capituloInicial;
    const versiculoFinal = match[5]
      ? Number(match[5])
      : versiculoInicial;

    const versiculos = [];

    for (
      let capitulo = capituloInicial;
      capitulo <= capituloFinal;
      capitulo++
    ) {
      const respostaBiblia = await fetch(
        `https://api.midvash.com/v1/alm1911/${livro}/${capitulo}`,
        { signal: AbortSignal.timeout(15000) }
      );

      if (!respostaBiblia.ok) {
        throw new Error("Falha ao consultar o texto bíblico.");
      }

      const payload = await respostaBiblia.json();
      const dados = payload.data || payload;
      const lista = dados.verses;

      if (!Array.isArray(lista)) {
        throw new Error("Formato inesperado na resposta bíblica.");
      }

      lista.forEach(versiculo => {
        const numero = Number(versiculo.number);

        const dentroDoIntervalo =
          (capitulo > capituloInicial ||
            numero >= versiculoInicial) &&
          (capitulo < capituloFinal ||
            numero <= versiculoFinal);

        if (dentroDoIntervalo) {
          versiculos.push({
            numero,
            texto: versiculo.text
          });
        }
      });
    }

    if (versiculos.length === 0) {
      throw new Error("Nenhum versículo encontrado.");
    }

    res.json({
      sucesso: true,
      data: liturgia.data,
      liturgia: liturgia.liturgia,
      referencia,
      titulo: leitura.titulo || "Evangelho do dia",
      versiculos,
      traducao: "Almeida 1911 (ALM1911)",
      credito: "Texto bíblico em domínio público — Almeida 1911.",
      fonteLiturgica: "API Liturgia Diária",
      fonteBiblica: "Midvash"
    });

  } catch (error) {
    console.error("Erro no Evangelho:", error.message);

    res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar o Evangelho do dia."
    });
  }
});

// ======================================
// CALENDÁRIO LITÚRGICO
// ======================================

const calendarioCache = new Map();

app.get("/api/calendario", async (req, res) => {
  const mes = Number(req.query.mes);
  const ano = Number(req.query.ano);

  if (
    !Number.isInteger(mes) || mes < 1 || mes > 12 ||
    !Number.isInteger(ano) || ano < 1900 || ano > 2100
  ) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Mês ou ano inválido."
    });
  }

  const chave = `${ano}-${String(mes).padStart(2, "0")}`;
  const cache = calendarioCache.get(chave);

  if (
    cache &&
    Date.now() - cache.horario < 24 * 60 * 60 * 1000
  ) {
    return res.json(cache.dados);
  }

  const totalDias = new Date(ano, mes, 0).getDate();
  const dias = new Array(totalDias);
  let proximoDia = 1;

  async function consultarDias() {
    while (true) {
      const dia = proximoDia++;

      if (dia > totalDias) return;

      try {
        const url = new URL("https://liturgia.up.railway.app/v2/");
        url.searchParams.set("dia", dia);
        url.searchParams.set("mes", mes);
        url.searchParams.set("ano", ano);

        const resposta = await fetch(url, {
          signal: AbortSignal.timeout(12000)
        });

        if (!resposta.ok) {
          throw new Error(`API retornou ${resposta.status}`);
        }

        const dados = await resposta.json();

        dias[dia - 1] = {
          dia,
          disponivel: true,
          data: dados.data || "",
          liturgia: dados.liturgia || "Celebração do dia",
          cor: dados.cor || ""
        };

      } catch (error) {
        console.error(
          `Erro na liturgia de ${dia}/${mes}/${ano}:`,
          error.message
        );

        dias[dia - 1] = {
          dia,
          disponivel: false
        };
      }
    }
  }

  await Promise.all(
    Array.from({ length: 5 }, () => consultarDias())
  );

  const resultado = {
    sucesso: true,
    mes,
    ano,
    dias,
    fonte: "API Liturgia Diária"
  };

  calendarioCache.set(chave, {
    horario: Date.now(),
    dados: resultado
  });

  res.json(resultado);
});


 // ======================================
 // PROTEÇÃO DE ARQUIVOS INTERNOS
 // ======================================

app.use((req, res, next) => {
  if (
    /^\/(?:server\.js|package(?:-lock)?\.json)$/i.test(req.path) ||
    /^\/(?:node_modules|\.git)(?:\/|$)/i.test(req.path)
  ) {
    return res.sendStatus(404);
  }

  next();
});

// ======================================
// ARQUIVOS DO SITE NA RAIZ DO PROJETO
// ======================================

app.use(express.static(__dirname));

// ======================================
// ROTAS NÃO ENCONTRADAS
// ======================================

app.use("/api", (req, res) => {
  res.status(404).json({
    sucesso: false,
    mensagem: "Rota de API não encontrada."
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ======================================
// INICIAR SERVIDOR
// ======================================

app.listen(PORT, () => {
  console.log(`Tólico disponível na porta ${PORT}`);
});
