
async function loadGospel() {
  const gospelDate = document.getElementById("gospelDate");
  const gospelDay = document.getElementById("gospelLiturgicalDay");
  const gospelReference = document.getElementById("gospelReference");
  const gospelTitle = document.getElementById("gospelTitle");
  const gospelText = document.getElementById("gospelText");
  const gospelCredit = document.getElementById("gospelCredit");
  const refreshGospel = document.getElementById("refreshGospel");

  if (!gospelText) {
    console.error("Elemento gospelText não encontrado no HTML.");
    return;
  }

  if (refreshGospel) {
    refreshGospel.disabled = true;
    refreshGospel.textContent = "Carregando...";
  }

  gospelText.textContent = "Carregando o Evangelho do dia...";

  try {
    const resposta = await fetch("/api/evangelho");
    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(
        dados.detalhe ||
        dados.mensagem ||
        "Não foi possível carregar o Evangelho."
      );
    }

    if (!dados.texto || !dados.texto.trim()) {
      throw new Error("O texto do Evangelho está vazio.");
    }

    if (gospelDate) {
      gospelDate.textContent = dados.data || "";
    }

    if (gospelDay) {
      gospelDay.textContent = dados.liturgia || "";
    }

    if (gospelReference) {
      gospelReference.textContent = dados.referencia || "";
    }

    if (gospelTitle) {
      gospelTitle.textContent = dados.titulo || "Evangelho do dia";
    }

    gospelText.textContent = dados.texto;

    if (gospelCredit) {
      gospelCredit.textContent =
        `Fonte: ${dados.fonte || "Liturgia Diária — API comunitária"}.`;
    }

  } catch (erro) {
    console.error("Erro ao exibir o Evangelho:", erro);

    gospelText.textContent =
      "Não foi possível carregar o Evangelho do dia. Tente novamente mais tarde.";

    if (gospelCredit) {
      gospelCredit.textContent = "Verifique sua conexão com o servidor.";
    }

  } finally {
    if (refreshGospel) {
      refreshGospel.disabled = false;
      refreshGospel.textContent = "Atualizar";
    }
  }
}

// Carrega o Evangelho quando a página abre.
document.addEventListener("DOMContentLoaded", () => {
  loadGospel();

  const refreshGospel = document.getElementById("refreshGospel");

  if (refreshGospel) {
    refreshGospel.addEventListener("click", loadGospel);
  }
});
