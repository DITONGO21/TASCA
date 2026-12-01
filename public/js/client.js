
const socket = io();

const ecraLogin = document.getElementById("ecra_de_login");
const telaChat = document.getElementById("tela_chat");

const loginForm = document.getElementById("login_form");
const usernameInput = document.getElementById("username");

const btnCriar = document.getElementById("btn_criar_sala");
const btnEntrar = document.getElementById("btn_entrar_sala");

const campoCodigo = document.getElementById("campo_codigo_sala");
const codigoInput = document.getElementById("codigo_sala");

const mensagensForm = document.getElementById("mensagens_form");
const mensagensInput = document.getElementById("mensagens_input");
const mensagensContainer = document.getElementById("mensagens");

const listaUsers = document.getElementById("lista_de_users");
const contadorUsers = document.getElementById("contador_de_usario");
const usuarioAtual = document.getElementById("usario_atual");
const typingStatus = document.getElementById("typing-status");

let nomeAtual = "";
let codigoSala = "";
let modoEntrada = "";
let typingTimeout;

btnCriar.addEventListener("click", () => {
    modoEntrada = "criar";
    campoCodigo.classList.add("d-none");
    criarSala();
});

btnEntrar.addEventListener("click", () => {
    modoEntrada = "entrar";
    campoCodigo.classList.remove("d-none");
    codigoInput.focus();
});

loginForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (modoEntrada !== "entrar") return;

    nomeAtual = usernameInput.value.trim();
    const codigo = codigoInput.value.trim().toUpperCase();

    if (!nomeAtual || !codigo) {
        alert("Preenche o teu nome e o código da sala.");
        return;
    }

    socket.emit("entrar-sala", {
        nome: nomeAtual,
        codigo
    }, tratarResposta);
});

function criarSala() {
    nomeAtual = usernameInput.value.trim();

    if (!nomeAtual) {
        alert("Introduz primeiro o teu nome.");
        usernameInput.focus();
        return;
    }

    socket.emit("criar-sala", {
        nome: nomeAtual
    }, tratarResposta);
}

function tratarResposta(resposta) {
    if (!resposta?.sucesso) {
        alert(resposta?.erro || "Não foi possível entrar na sala.");
        return;
    }

    entrarNaInterface(resposta);
}

function entrarNaInterface(resposta) {
    codigoSala = resposta.codigo;

    ecraLogin.classList.add("d-none");
    telaChat.classList.remove("d-none");

    usuarioAtual.textContent = nomeAtual;

    const tituloSala = document.querySelector(".brand small");
    if (tituloSala) {
        tituloSala.textContent = `/ sala ${codigoSala}`;
    }

    const info = document.querySelector(".conversa_info");
    if (info) {
        info.textContent = `Código da sala: ${codigoSala}`;
    }

    atualizarParticipantes(resposta.participantes);
    adicionarAviso(`Entraste na sala ${codigoSala}.`, "entrou");
}

socket.on("participantes", atualizarParticipantes);

socket.on("participante-entrou", (participante) => {
    adicionarAviso(`${participante.nome} entrou na sala.`, "entrou");
});

socket.on("participante-saiu", (participante) => {
    adicionarAviso(`${participante.nome} saiu da sala.`, "saiu");
});

function atualizarParticipantes(participantes) {
    listaUsers.innerHTML = "";

    participantes.forEach((participante) => {
        const item = document.createElement("div");
        item.className = "usuario_item";

        if (participante.id === socket.id) {
            item.classList.add("atual");
        }

        const avatar = document.createElement("div");
        avatar.className = "usuario_avatar";
        avatar.textContent = participante.nome.charAt(0).toUpperCase();

        const nome = document.createElement("span");
        nome.textContent = participante.nome;

        item.append(avatar, nome);
        listaUsers.appendChild(item);
    });

    contadorUsers.textContent = participantes.length;
}

mensagensForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const texto = mensagensInput.value.trim();

    if (!texto) return;

    socket.emit("mensagem", texto);
    mensagensInput.value = "";
    socket.emit("typing", false);
});

socket.on("nova-mensagem", adicionarMensagem);

function adicionarMensagem(mensagem) {
    const elemento = document.createElement("div");
    elemento.className = "mensagem nova_mensagem";

    if (mensagem.socketId === socket.id) {
        elemento.classList.add("propria");
    }

    const autor = document.createElement("div");
    autor.className = "mensagem_autor";
    autor.textContent = mensagem.autor;

    const conteudo = document.createElement("div");
    conteudo.className = "mensagem_conteudo";
    conteudo.textContent = mensagem.texto;

    const hora = document.createElement("div");
    hora.className = "mensagem_hora";
    hora.textContent = new Date(mensagem.hora).toLocaleTimeString(
        "pt-PT",
        { hour: "2-digit", minute: "2-digit" }
    );

    elemento.append(autor, conteudo, hora);
    mensagensContainer.appendChild(elemento);

    mensagensContainer.scrollTop = mensagensContainer.scrollHeight;
}

function adicionarAviso(texto, tipo = "") {
    const aviso = document.createElement("div");
    aviso.className = `aviso ${tipo}`;
    aviso.textContent = texto;

    mensagensContainer.appendChild(aviso);
    mensagensContainer.scrollTop = mensagensContainer.scrollHeight;
}

mensagensInput.addEventListener("input", () => {
    socket.emit("typing", true);

    clearTimeout(typingTimeout);

    typingTimeout = setTimeout(() => {
        socket.emit("typing", false);
    }, 1200);
});

socket.on("typing", ({ nome, aEscrever }) => {
    typingStatus.textContent = aEscrever
        ? `${nome} está a escrever...`
        : "";
});

socket.on("sala-terminada", () => {
    alert("A sala foi terminada.");
    window.location.reload();
});

socket.on("connect_error", () => {
    alert("Não foi possível ligar ao servidor.");
});
