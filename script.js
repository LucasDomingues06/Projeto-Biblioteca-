document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("formLivro");
  const lista = document.getElementById("listaLivros");
  const busca = document.getElementById("busca");

  let livros = JSON.parse(localStorage.getItem("livros")) || [];
  exibirLivros(livros);

  form.addEventListener("submit", async function (e) {
    e.preventDefault();

    const titulo = document.getElementById("titulo").value.trim();
    const autor = document.getElementById("autor").value.trim();
    const categoria = document.getElementById("categoria").value.trim();
    const capaInput = document.getElementById("capa");
    const arquivoInput = document.getElementById("arquivo");

    if (!arquivoInput.files[0]) {
      alert("Por favor, selecione o arquivo PDF do livro.");
      return;
    }

    // Preparar FormData para upload
    const formData = new FormData();
    formData.append("titulo", titulo);
    formData.append("autor", autor);
    formData.append("categoria", categoria);

    if (capaInput.files[0]) {
      formData.append("capa", capaInput.files[0]);
    }

    formData.append("arquivo", arquivoInput.files[0]);

    try {
      const response = await fetch("http://localhost:3000/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        alert("Falha no upload do arquivo.");
        return;
      }

      const data = await response.json();

      const livro = {
        titulo,
        autor,
        categoria,
        capa: data.capaPath || "https://via.placeholder.com/200x250?text=Sem+Capa",
        arquivo: data.arquivoPath,
      };

      livros.push(livro);
      salvarLivros();
      exibirLivros(livros);
      form.reset();
    } catch (error) {
      alert("Erro ao enviar os arquivos: " + error.message);
    }
  });

  busca.addEventListener("input", function () {
    const termo = busca.value.toLowerCase();
    const filtrados = livros.filter((livro) =>
      livro.titulo.toLowerCase().includes(termo)
    );
    exibirLivros(filtrados);
  });

  window.filtrarCategoria = function (cat) {
    if (cat === "Todos") {
      exibirLivros(livros);
    } else {
      const filtrados = livros.filter((livro) => livro.categoria === cat);
      exibirLivros(filtrados);
    }
  };

  window.excluirLivro = function (index) {
    if (confirm("Tem certeza que deseja excluir este livro?")) {
      livros.splice(index, 1);
      salvarLivros();
      exibirLivros(livros);
    }
  };

  function exibirLivros(listaLivros) {
    // Ordena livros em ordem alfabética pelo título (case insensitive, português)
    listaLivros.sort((a, b) =>
      a.titulo.localeCompare(b.titulo, 'pt', { sensitivity: 'base' })
    );

    lista.innerHTML = "";
    listaLivros.forEach((livro, index) => {
      const div = document.createElement("div");
      div.classList.add("livro");

      div.innerHTML = `
        <img src="${livro.capa}" alt="Capa do livro" />
        <h3>${livro.titulo}</h3>
        <p>${livro.autor}</p>
        <p><em>${livro.categoria}</em></p>
        <a href="${livro.arquivo}" target="_blank">📖 Ler</a>
        <a href="${livro.arquivo}" download>📥 Baixar</a>
        <button onclick="excluirLivro(${index})">🗑️ Excluir</button>
      `;

      lista.appendChild(div);
    });
  }

  function salvarLivros() {
    localStorage.setItem("livros", JSON.stringify(livros));
  }
});
