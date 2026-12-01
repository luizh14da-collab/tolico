const express = require("express");
const Parser = require("rss-parser");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const parser = new Parser({
  timeout: 20000,
  headers: {
    "User-Agent": "TolicoCatholicNews/1.0 (RSS reader)"
  }
});

// Feeds RSS. A rota do Vaticano fica informativa até haver um feed
// oficial confirmado para não apresentar conteúdo incorreto.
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

// Rotas da API são declaradas antes dos arquivos estáticos.
app.get("/api/health", (req, res) => {
  res.json({ sucesso: true, servidor: "Tólico", status: "online" });
});


app.get("/api/evangelho", async (req, res) => {
  try {
    const resposta = await fetch(
      "https://liturgia.up.railway.app/v2/"
    );

    if (!resposta.ok) {
      throw new Error("Falha ao consultar a liturgia");
    }

    const dados = await resposta.json();

    const evangelhos = dados.leituras?.evangelho;

    if (!Array.isArray(evangelhos) || evangelhos.length === 0) {
      throw new Error("Evangelho não encontrado");
    }

    const evangelho = evangelhos[0];

    res.json({
      sucesso: true,
      data: dados.data,
      liturgia: dados.liturgia,
      referencia: evangelho.referencia || "",
      titulo: evangelho.titulo || "Evangelho do dia",
      texto: evangelho.texto || "",
      fonte: "Liturgia Diária — API comunitária"
    });

  } catch (error) {
    console.error("Erro no Evangelho:", error);

    res.status(502).json({
      sucesso: false,
      mensagem: error.message
    });
  }
});

app.get("/api/noticias/:fonte", async (req, res) => {
  const chave = req.params.fonte;

  if (chave === "vaticano") {
    return res.status(501).json({
      sucesso: false,
      mensagem: "Ainda não há um feed RSS oficial do Vaticano configurado. Acesse https://www.vatican.va/ para consultar as publicações."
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

    return res.json({
      sucesso: true,
      fonte: fonte.nome,
      noticias
    });
  } catch (error) {
    console.error(`Erro ao consultar ${fonte.nome}:`, error.message);
    return res.status(502).json({
      sucesso: false,
      mensagem: `Não foi possível consultar o feed de ${fonte.nome}. O feed pode estar temporariamente indisponível.`
    });
  }
});


// EVANGELHO DO DIA
app.get("/api/evangelho", async (req, res) => {
  try {
    const liturgiaResponse = await fetch(
      "https://liturgia.up.railway.app/v2/",
      { signal: AbortSignal.timeout(15000) }
    );

    if (!liturgiaResponse.ok) {
      throw new Error("Não foi possível consultar a liturgia diária.");
    }

    const liturgia = await liturgiaResponse.json();
    const evangelhos = liturgia.leituras?.evangelho;

    if (!Array.isArray(evangelhos) || evangelhos.length === 0) {
      throw new Error("A referência do Evangelho não foi encontrada.");
    }

    // Usa a primeira forma disponibilizada pela fonte litúrgica.
    const leitura = evangelhos[0];
    const referencia = leitura.referencia;

    // Identifica o livro, capítulo e intervalo de versículos.
    const match = referencia.match(
      /^(Mt|Mc|Lc|Jo)\s+(\d+),\s*(\d+)(?:\s*[-–]\s*(?:(\d+),\s*)?(\d+))?/i
    );

    if (!match) {
      throw new Error("Não foi possível interpretar a referência: " + referencia);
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
      const bibleResponse = await fetch(
        `https://api.midvash.com/v1/alm1911/${livro}/${capitulo}`,
        { signal: AbortSignal.timeout(15000) }
      );

      if (!bibleResponse.ok) {
        throw new Error("Não foi possível consultar o texto bíblico.");
      }

      const biblePayload = await bibleResponse.json();
      const bibleData = biblePayload.data || biblePayload;
      const lista = bibleData.verses;

      if (!Array.isArray(lista)) {
        throw new Error("Formato inesperado na resposta da Bíblia.");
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
      throw new Error("Nenhum versículo foi encontrado.");
    }

    return res.json({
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
    console.error("Erro ao carregar Evangelho:", error.message);

    return res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar o Evangelho do dia. Tente novamente mais tarde."
    });
  }
});


// CALENDÁRIO LITÚRGICO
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
      mensagem: "Informe um mês e um ano válidos."
    });
  }

  const chave = `${ano}-${String(mes).padStart(2, "0")}`;
  const cache = calendarioCache.get(chave);

  // Cache de 24 horas para evitar consultar a API repetidamente.
  if (cache && Date.now() - cache.horario < 24 * 60 * 60 * 1000) {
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
          dias[dia - 1] = {
            dia,
            disponivel: false
          };
          continue;
        }

        const dados = await resposta.json();

        dias[dia - 1] = {
          dia,
          disponivel: true,
          liturgia: dados.liturgia || "Celebração do dia",
          cor: dados.cor || "",
          data: dados.data || ""
        };
      } catch (erro) {
        console.error(`Erro na liturgia de ${dia}/${mes}/${ano}:`, erro.message);

        dias[dia - 1] = {
          dia,
          disponivel: false
        };
      }
    }
  }

  // Limita a cinco consultas simultâneas.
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

  try {
    const totalDias = new Date(ano, mes, 0).getDate();

    const consultas = Array.from(
      { length: totalDias },
      (_, index) => index + 1
    );

    const dias = await Promise.all(
      consultas.map(async dia => {
        try {
          const url = new URL("https://liturgia.up.railway.app/v2/");
          url.searchParams.set("dia", dia);
          url.searchParams.set("mes", mes);
          url.searchParams.set("ano", ano);

          const resposta = await fetch(url, {
            signal: AbortSignal.timeout(15000)
          });

          if (!resposta.ok) {
            throw new Error(`API retornou ${resposta.status}`);
          }

          const dados = await resposta.json();

          return {
            dia,
            disponivel: true,
            data: dados.data,
            liturgia: dados.liturgia,
            cor: dados.cor
          };
        } catch (erro) {
          console.error(`Erro em ${dia}/${mes}/${ano}:`, erro.message);

          return {
            dia,
            disponivel: false
          };
        }
      })
    );

    res.json({
      sucesso: true,
      mes,
      ano,
      dias,
      fonte: "API Liturgia Diária"
    });

  } catch (erro) {
    console.error("Erro no calendário:", erro);

    res.status(502).json({
      sucesso: false,
      mensagem: "Não foi possível carregar o calendário."
    });
  }
});

// Qualquer rota não-API serve o site. Rotas /api desconhecidas retornam JSON,
// evitando que o navegador receba index.html ao chamar uma API inexistente.
app.use("/api", (req, res) => {
  res.status(404).json({
    sucesso: false,
    mensagem: "Rota de API não encontrada."
  });
});

app.use(express.static(path.join(__dirname, "public")));

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Tólico disponível em http://localhost:${PORT}`);
  console.log(`Teste da API: http://localhost:${PORT}/api/health`);
});
