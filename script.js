const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");

menuBtn.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.textContent = open ? "✕" : "☰";
});

navLinks.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.textContent = "☰";
  });
});

document.getElementById("year").textContent = new Date().getFullYear();

const newsList = document.getElementById("newsList");
const newsHeading = document.getElementById("newsHeading");
const sourceButtons = document.querySelectorAll("[data-fonte]");
const refreshButton = document.getElementById("refreshNews");

let currentSource = "vaticannews";
let requestNumber = 0;

const sourceNames = {
  vaticannews: "Vatican News",
  cnbb: "CNBB",
  vaticano: "Vaticano"
};

function showMessage(message) {
  newsList.replaceChildren();
  const status = document.createElement("div");
  status.className = "news-status";
  status.textContent = message;
  newsList.appendChild(status);
}

function formatDate(value) {
  if (!value) return "Data não informada";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Data não informada"
    : date.toLocaleDateString("pt-BR");
}

async function loadNews(source) {
  currentSource = source;
  const thisRequest = ++requestNumber;

  newsHeading.textContent = sourceNames[source] || "Notícias";
  sourceButtons.forEach(button => {
    const active = button.dataset.fonte === source;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  showMessage("Carregando publicações de " + (sourceNames[source] || source) + "...");

  try {
    const response = await fetch("/api/noticias/" + encodeURIComponent(source), {
      headers: { "Accept": "application/json" }
    });

    const contentType = response.headers.get("content-type") || "";
    const rawBody = await response.text();

    if (!contentType.includes("application/json")) {
      console.error("Resposta não JSON recebida da API:", rawBody.slice(0, 500));
      throw new Error(
        "O servidor retornou uma página HTML em vez de JSON. Confirme se está usando o server.js atualizado e acessando http://localhost:3000."
      );
    }

    let data;
    try {
      data = JSON.parse(rawBody);
    } catch {
      throw new Error("A resposta da API está em formato JSON inválido.");
    }

    if (thisRequest !== requestNumber) return;

    if (!response.ok || !data.sucesso) {
      throw new Error(data.mensagem || "Não foi possível carregar esta fonte.");
    }

    newsList.replaceChildren();

    if (!Array.isArray(data.noticias) || data.noticias.length === 0) {
      showMessage("Nenhuma publicação foi encontrada nesta fonte.");
      return;
    }

    data.noticias.forEach(item => {
      const article = document.createElement("article");
      article.className = "live-card";

      const body = document.createElement("div");
      body.className = "live-card-body";

      const sourceLabel = document.createElement("span");
      sourceLabel.className = "live-source";
      sourceLabel.textContent = data.fonte || sourceNames[source];

      const title = document.createElement("h4");
      title.textContent = item.titulo || "Notícia sem título";

      const summary = document.createElement("p");
      summary.textContent = item.resumo || "Acesse a publicação original para consultar os detalhes.";

      const date = document.createElement("span");
      date.className = "live-date";
      date.textContent = formatDate(item.data);

      body.append(sourceLabel, title, summary, date);

      if (item.link) {
        const link = document.createElement("a");
        link.className = "live-link";
        link.href = item.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Ler notícia completa ↗";
        body.appendChild(link);
      }

      article.appendChild(body);
      newsList.appendChild(article);
    });
  } catch (error) {
    if (thisRequest !== requestNumber) return;
    console.error("Falha ao carregar notícias:", error);
    showMessage(error.message || "Não foi possível carregar as notícias. Tente novamente.");
  }
}

sourceButtons.forEach(button => {
  button.addEventListener("click", () => {
    loadNews(button.dataset.fonte);
    document.getElementById("noticias").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });
});

refreshButton.addEventListener("click", () => loadNews(currentSource));


// =================================
// EVANGELHO DO DIA
// =================================

const gospelDate = document.getElementById("gospelDate");
const gospelDay = document.getElementById("gospelLiturgicalDay");
const gospelReference = document.getElementById("gospelReference");
const gospelTitle = document.getElementById("gospelTitle");
const gospelText = document.getElementById("gospelText");
const gospelCredit = document.getElementById("gospelCredit");
const refreshGospel = document.getElementById("refreshGospel");

 
async function loadGospel() {
  gospelDate.textContent = "Atualizando...";
  gospelDay.textContent = "Carregando liturgia...";
  gospelReference.textContent = "";
  gospelTitle.textContent = "";
  gospelText.textContent = "Buscando o Evangelho do dia...";
  gospelCredit.textContent = "";

  try {
    const response = await fetch("/api/evangelho", {
      headers: { Accept: "application/json" }
    });

    const data = await response.json();

    if (!response.ok || !data.sucesso) {
      throw new Error(data.mensagem || "Não foi possível carregar o Evangelho.");
    }

    gospelDate.textContent = data.data || "";
    gospelDay.textContent = data.liturgia || "Liturgia do dia";
    gospelReference.textContent = data.referencia || "";
    gospelTitle.textContent = data.titulo || "Proclamação do Evangelho";

    // Aceita tanto texto simples quanto uma lista de versículos.
    gospelText.replaceChildren();

    if (Array.isArray(data.versiculos) && data.versiculos.length > 0) {
      data.versiculos.forEach(versiculo => {
        const paragraph = document.createElement("p");
        paragraph.className = "gospel-verse";

        const number = document.createElement("span");
        number.className = "gospel-verse-number";
        number.textContent = versiculo.numero || "";

        const text = document.createElement("span");
        text.textContent = versiculo.texto || "";

        paragraph.append(number, text);
        gospelText.appendChild(paragraph);
      });
    } else if (typeof data.texto === "string" && data.texto.trim()) {
      const paragraph = document.createElement("p");
      paragraph.className = "gospel-verse";
      paragraph.textContent = data.texto;
      gospelText.appendChild(paragraph);
    } else {
      throw new Error("O texto do Evangelho não foi encontrado na resposta da API.");
    }

    gospelCredit.textContent =
      data.credito
        ? `${data.credito} Tradução: ${data.traducao || "Não informada"}.`
        : `Fonte: ${data.fonte || "Liturgia Diária — API comunitária"}.`;

  } catch (error) {
    console.error("Erro no Evangelho:", error);

    gospelDay.textContent = "Evangelho temporariamente indisponível";
    gospelText.textContent =
      error.message || "Não foi possível carregar a leitura.";

    gospelCredit.textContent =
      "Tente novamente mais tarde ou consulte a liturgia oficial da CNBB.";
  }
}


refreshGospel.addEventListener("click", loadGospel);

// Inicialização
loadNews(currentSource);
loadGospel();

// Atualização das notícias a cada 30 minutos.
setInterval(() => loadNews(currentSource), 30 * 60 * 1000);

