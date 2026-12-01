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

// ================================
// QUIZ BÍBLICO
// ================================

const quizQuestions = [
  {
    question: "Quem construiu a arca por ordem de Deus?",
    options: ["Abraão", "Noé", "Moisés"],
    answer: 1,
    explanation: "Noé construiu a arca conforme a orientação de Deus (Gênesis 6)."
  },
  {
    question: "Qual foi o primeiro livro da Bíblia?",
    options: ["Êxodo", "Salmos", "Gênesis"],
    answer: 2,
    explanation: "Gênesis é o primeiro livro da Bíblia."
  },
  {
    question: "Em qual cidade Jesus nasceu?",
    options: ["Belém", "Nazaré", "Jerusalém"],
    answer: 0,
    explanation: "Jesus nasceu em Belém (Mateus 2,1)."
  }
];

let quizIndex = 0;

const quizQuestion = document.getElementById("quizQuestion");
const quizOptions = document.getElementById("quizOptions");
const quizResult = document.getElementById("quizResult");
const nextQuestion = document.getElementById("nextQuestion");

function showQuizQuestion() {
  const question = quizQuestions[quizIndex];

  quizQuestion.textContent = question.question;
  quizOptions.replaceChildren();
  quizResult.textContent = "";
  nextQuestion.hidden = true;

  question.options.forEach((option, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = option;

    button.addEventListener("click", () => {
      const correct = index === question.answer;

      quizOptions.querySelectorAll("button").forEach((item, i) => {
        item.disabled = true;

        if (i === question.answer) {
          item.classList.add("correct");
        } else if (i === index && !correct) {
          item.classList.add("incorrect");
        }
      });

      quizResult.textContent = correct
        ? "Resposta correta! " + question.explanation
        : "Não foi dessa vez. " + question.explanation;

      nextQuestion.hidden = false;
      nextQuestion.textContent =
        quizIndex === quizQuestions.length - 1
          ? "Recomeçar quiz ↻"
          : "Próxima pergunta →";
    });

    quizOptions.appendChild(button);
  });
}

nextQuestion.addEventListener("click", () => {
  quizIndex = (quizIndex + 1) % quizQuestions.length;
  showQuizQuestion();
});

showQuizQuestion();



// ======================================
// CALENDÁRIO LITÚRGICO AUTOMÁTICO
// ======================================

const calendarMonth = document.getElementById("calendarMonth");
const calendarDays = document.getElementById("calendarDays");
const calendarEventList = document.getElementById("calendarEventList");
const prevMonth = document.getElementById("prevMonth");
const nextMonth = document.getElementById("nextMonth");

let calendarDate = new Date();
calendarDate.setDate(1);

let selectedDate = new Date();
let liturgicalDays = [];
let calendarRequest = 0;

const liturgicalColors = {
  branco: "#818181",
  vermelho: "#a52a35",
  verde: "#397b4b",
  roxo: "#713c91",
  rosa: "#efa9c8",
  preto: "#222222"
};

// Calcula a data da Páscoa pelo calendário gregoriano.
function calculateEaster(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return new Date(year, month - 1, day);
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function dateOnly(date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
}

// Identifica o tempo litúrgico pelo calendário.
function getLiturgicalSeason(date) {
  const year = date.getFullYear();
  const easter = calculateEaster(year);

  const ashWednesday = addDays(easter, -46);
  const holyThursday = addDays(easter, -3);
  const goodFriday = addDays(easter, -2);
  const pentecost = addDays(easter, 49);

  // Epifania no domingo entre 2 e 8 de janeiro.
  const epiphany = new Date(year, 0, 2);

  while (
    epiphany.getDay() !== 0 &&
    epiphany.getDate() <= 8
  ) {
    epiphany.setDate(epiphany.getDate() + 1);
  }

  // Batismo do Senhor: domingo seguinte à Epifania.
  const baptism = addDays(epiphany, 7);

  // Primeiro domingo do Advento.
  const advent = new Date(year, 10, 27);

  while (advent.getDay() !== 0) {
    advent.setDate(advent.getDate() + 1);
  }

  const christmasStart = new Date(year, 11, 25);
  const christmasEnd = baptism;

  const current = dateOnly(date);

  if (current >= advent && current < christmasStart) {
    return "Tempo do Advento";
  }

  if (
    current >= christmasStart ||
    current <= christmasEnd
  ) {
    return "Tempo do Natal";
  }

  if (current >= holyThursday && current <= addDays(easter, -1)) {
    return "Tríduo Pascal";
  }

  if (current >= ashWednesday && current < holyThursday) {
    return "Tempo da Quaresma";
  }

  if (current >= easter && current <= pentecost) {
    return "Tempo Pascal";
  }

  return "Tempo Comum";
}

function getColorClass(color) {
  const normalized = (color || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const classes = {
    branco: "white",
    vermelho: "red",
    verde: "green",
    roxo: "roxo",
    rosa: "rosa",
    preto: "black"
  };

  return classes[normalized] || "";
}

function getColorName(color) {
  if (!color) return "Não informada";

  return color.charAt(0).toUpperCase() + color.slice(1).toLowerCase();
}

function dateKey(year, month, day) {
  return [
    year,
    String(month + 1).padStart(2, "0"),
    String(day).padStart(2, "0")
  ].join("-");
}

// Busca as celebrações de todo o mês no servidor.
async function loadLiturgicalMonth() {
  const request = ++calendarRequest;
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth() + 1;

  calendarMonth.textContent = "Carregando...";

  try {
    const response = await fetch(
      `/api/calendario?mes=${month}&ano=${year}`
    );

    const data = await response.json();

    if (!response.ok || !data.sucesso) {
      throw new Error(data.mensagem || "Falha ao consultar o calendário.");
    }

    if (request !== calendarRequest) return;

    liturgicalDays = data.dias || [];

    renderCalendar();
  } catch (error) {
    if (request !== calendarRequest) return;

    console.error("Erro no calendário litúrgico:", error);

    calendarMonth.textContent = "Calendário indisponível";
    calendarDays.replaceChildren();
    calendarEventList.textContent =
      "Não foi possível consultar as celebrações. Tente novamente.";
  }
}

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  calendarMonth.textContent = calendarDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  });

  calendarDays.replaceChildren();

  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    calendarDays.appendChild(document.createElement("span"));
  }

  for (let day = 1; day <= totalDays; day++) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = day;

    const info = liturgicalDays[day - 1];

    if (info && info.disponivel && info.cor) {
      const colorClass = getColorClass(info.cor);

      if (colorClass) {
        button.classList.add("liturgical-" + colorClass);
      }

      const colorKey = info.cor.toLowerCase();
      if (liturgicalColors[colorKey]) {
        button.style.borderBottomColor = liturgicalColors[colorKey];
      }
    }

    const isSelected =
      selectedDate.getFullYear() === year &&
      selectedDate.getMonth() === month &&
      selectedDate.getDate() === day;

    if (isSelected) {
      button.classList.add("selected");
    }

    button.addEventListener("click", () => {
      selectedDate = new Date(year, month, day);
      renderCalendar();
      renderCalendarEvents();
    });

    calendarDays.appendChild(button);
  }

  renderCalendarEvents();
}

// Mostra a celebração e o tempo litúrgico da data escolhida.
function renderCalendarEvents() {
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const day = selectedDate.getDate();

  const title = document.createElement("strong");
  title.textContent = selectedDate.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const info = liturgicalDays[day - 1];

  calendarEventList.replaceChildren();
  calendarEventList.appendChild(title);

  if (!info || !info.disponivel) {
    const message = document.createElement("p");
    message.textContent =
      "A celebração desta data não está disponível na fonte consultada.";
    calendarEventList.appendChild(message);
    return;
  }

  const celebration = document.createElement("p");
  celebration.textContent = info.liturgia;

  const season = document.createElement("p");
  season.textContent = getLiturgicalSeason(selectedDate);

  const color = document.createElement("p");
  color.className = "event-color";
  color.textContent = "Cor litúrgica: " + getColorName(info.cor);

  if (info.cor) {
    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.backgroundColor =
      liturgicalColors[info.cor.toLowerCase()] || "#ccc";

    color.prepend(dot, " ");
  }

  calendarEventList.append(celebration, season, color);
}

prevMonth.addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() - 1);
  loadLiturgicalMonth();
});

nextMonth.addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() + 1);
  loadLiturgicalMonth();
});

// Inicialização
loadLiturgicalMonth();
