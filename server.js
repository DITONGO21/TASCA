
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const MAX_PARTICIPANTES = 5;

const salas = new Map();

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

function gerarCodigo() {
    return crypto.randomBytes(4).toString("hex").toUpperCase().slice(0, 6);
}

function obterParticipantes(sala) {
    return [...sala.participantes.values()];
}

io.on("connection", (socket) => {

    socket.on("criar-sala", ({ nome }, callback) => {
        if (typeof nome !== "string" || !nome.trim()) {
            return callback?.({ erro: "Introduz um nome válido." });
        }

        let codigo;

        do {
            codigo = gerarCodigo();
        } while (salas.has(codigo));

        const sala = {
            codigo,
            anfitriao: socket.id,
            participantes: new Map()
        };

        salas.set(codigo, sala);
        entrarNaSala(socket, sala, nome, callback);
    });

    socket.on("entrar-sala", ({ nome, codigo }, callback) => {
        if (typeof nome !== "string" || !nome.trim()) {
            return callback?.({ erro: "Introduz um nome válido." });
        }

        if (typeof codigo !== "string") {
            return callback?.({ erro: "Código inválido." });
        }

        const sala = salas.get(codigo.trim().toUpperCase());

        if (!sala) {
            return callback?.({ erro: "Esta sala não existe." });
        }

        if (sala.participantes.size >= MAX_PARTICIPANTES) {
            return callback?.({ erro: "A sala está cheia." });
        }

        entrarNaSala(socket, sala, nome, callback);
    });

    socket.on("mensagem", (texto) => {
        const sala = encontrarSala(socket.id);

        if (!sala || typeof texto !== "string") return;

        const mensagem = texto.trim().slice(0, 500);
        if (!mensagem) return;

        const participante = sala.participantes.get(socket.id);

        io.to(sala.codigo).emit("nova-mensagem", {
            autor: participante.nome,
            texto: mensagem,
            hora: new Date().toISOString(),
            socketId: socket.id
        });
    });

    socket.on("sinalizacao", ({ destino, dados }) => {
        const sala = encontrarSala(socket.id);

        if (!sala || !sala.participantes.has(destino)) return;

        io.to(destino).emit("sinalizacao", {
            origem: socket.id,
            dados
        });
    });

    socket.on("typing", (aEscrever) => {
        const sala = encontrarSala(socket.id);
        if (!sala) return;

        socket.to(sala.codigo).emit("typing", {
            nome: sala.participantes.get(socket.id).nome,
            aEscrever: Boolean(aEscrever)
        });
    });

    socket.on("terminar-sala", () => {
        const sala = encontrarSala(socket.id);

        if (!sala || sala.anfitriao !== socket.id) return;

        io.to(sala.codigo).emit("sala-terminada");
        salas.delete(sala.codigo);

        for (const id of sala.participantes.keys()) {
            const participante = io.sockets.sockets.get(id);
            participante?.leave(sala.codigo);
        }
    });

    socket.on("sair-sala", () => {
        removerParticipante(socket);
    });

    socket.on("disconnect", () => {
        removerParticipante(socket);
    });
});

function entrarNaSala(socket, sala, nome, callback) {
    const participante = {
        id: socket.id,
        nome: nome.trim().slice(0, 20),
        anfitriao: sala.anfitriao === socket.id
    };

    sala.participantes.set(socket.id, participante);
    socket.join(sala.codigo);

    socket.emit("participantes", obterParticipantes(sala));

    socket.to(sala.codigo).emit("participante-entrou", participante);

    callback?.({
        sucesso: true,
        codigo: sala.codigo,
        anfitriao: participante.anfitriao,
        participantes: obterParticipantes(sala)
    });
}

function encontrarSala(socketId) {
    return [...salas.values()].find(
        sala => sala.participantes.has(socketId)
    );
}

function removerParticipante(socket) {
    const sala = encontrarSala(socket.id);
    if (!sala) return;

    const participante = sala.participantes.get(socket.id);

    sala.participantes.delete(socket.id);
    socket.leave(sala.codigo);

    io.to(sala.codigo).emit("participante-saiu", {
        id: socket.id,
        nome: participante.nome
    });

    if (sala.participantes.size === 0 || sala.anfitriao === socket.id) {
        io.to(sala.codigo).emit("sala-terminada");

        for (const id of sala.participantes.keys()) {
            io.sockets.sockets.get(id)?.leave(sala.codigo);
        }

        salas.delete(sala.codigo);
    }
}

server.listen(PORT, () => {
    console.log(`TASCA disponível em http://localhost:${PORT}`);
});
